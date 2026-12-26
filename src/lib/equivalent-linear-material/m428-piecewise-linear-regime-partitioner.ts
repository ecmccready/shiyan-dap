/**
 * M428 Piecewise-Linear Regime Partitioner with Measured CPU_LIVE Yield Knees
 * (aethel.equivalent-linear-material.m428-piecewise-linear-regime-partitioner/1).
 * PR 1 of 20 in the M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine
 * sequential additive rollout (Pass 1).
 *
 * Idea ("making a nonlinear material behave like a linear equation"): a nonlinear response curve can be
 * represented by locally linear pieces joined at measured yield knees, keeping linear-grade behaviour
 * inside each regime while capturing the slope change across regimes.
 *
 * For each M254 Blackwell-reference workload class, the measured CPU_LIVE response curve is the M393
 * interior probe set: abscissa s = surface coordinate of the schedule control (unclipped; the M373
 * policy coordinate P clips at 1), response y = live cost ratio (deterministic units / baseline units).
 *
 *   segment slope      m_k   = (y_{k+1} - y_k) / (s_{k+1} - s_k)
 *   slope ratio        rho_k = max(|m_{k-1}|, |m_k|) / min(|m_{k-1}|, |m_k|)
 *   knee at knot k     <=>   sign(m_{k-1}) != sign(m_k)  OR  rho_k >= KNEE_SLOPE_MAGNITUDE_RATIO (declared 4)
 *
 * A gradual, smoothly curving decay (for example a slope that halves from segment to segment, rho = 2)
 * is not treated as a knee; a knee marks a localized break in slope.
 *   regime             =     consecutive knots between regime boundaries (domain ends and knees)
 *   regime line        =     chord through the measured boundary knots (continuous at every knee by construction)
 *   piecewise interpolant =  linear interpolation between consecutive measured knots (continuous everywhere)
 *
 * The state X = [C, M, B, L, P] of every probe is recorded, and each regime carries the component box it covers.
 *
 * Live imports: M393 interior estimator (CPU_LIVE probes) and M373 observation adapter (M254 endpoints).
 * Deterministic digests: wall-clock telemetry never enters a hash.
 *
 * Honesty: the partition is a SIMULATION_ONLY model fitted to CPU_LIVE surface measurements. It is a
 * mathematical virtual-material construction, not a physical material, and nothing ran on a GPU.
 * virtualMaterialModel: true, physicalSiliconRequired: false, canOverrideCpuGate: false.
 */
import { createHash } from "node:crypto";
import {
  M373_CONTRACT,
  runM373ObservationAdapter,
  verifyM373ObservationManifest,
} from "../nonlinear-compute-dynamics/m373-m254-dynamics-observation-adapter";
import {
  M393_CONTRACT,
  runM393InteriorEstimator,
  type ProbeRecord,
} from "../nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator";

export const M428_CONTRACT = "aethel.equivalent-linear-material.m428-piecewise-linear-regime-partitioner/1" as const;
export const M428_MILESTONE = "M428" as const;
export const M428_PR_POSITION = "PR 1 of 20" as const;
export const M428_PASS = "PASS_1_EQUIVALENT_LINEAR_CORE" as const;
export const M428_SEQUENCE =
  "M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine Sequential Additive Rollout" as const;
export const M428_MODEL_NAME = "PIECEWISE_LINEAR_REGIME_PARTITION_WITH_MEASURED_CPU_LIVE_KNEES" as const;

export const M428_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/equivalent-linear-material/m428-piecewise-linear-regime-partitioner.ts",
  "scripts/check-m428-piecewise-linear-regime-partitioner.ts",
]);

export const M428_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export interface M428HonestyBlock {
  readonly substrateMode: "CPU_LIVE_SOLE_LIVE";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualMaterialModel: true;
  readonly virtualMaterialIsPhysicalMaterial: false;
  readonly physicalSiliconRequired: false;
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly fabricatedPhysicalHardwareClaims: false;
  readonly noExternalCeilingAssumed: true;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGate: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly physicalBoardStatus: "needs real board";
}

export const M428_HONESTY: M428HonestyBlock = Object.freeze({
  substrateMode: "CPU_LIVE_SOLE_LIVE",
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualMaterialModel: true,
  virtualMaterialIsPhysicalMaterial: false,
  physicalSiliconRequired: false,
  virtualSiliconMode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
  cpuLiveAlwaysGoverns: true,
  fabricatedPhysicalHardwareClaims: false,
  noExternalCeilingAssumed: true,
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

export type M428Vector = readonly [number, number, number, number, number];
export const M428_COMPONENTS = Object.freeze(["C", "M", "B", "L", "P"] as const);
export const M428_KNEE_SLOPE_MAGNITUDE_RATIO = 4 as const;
export const M428_CONTINUITY_TOLERANCE = 1e-9 as const;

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
// Measured knots
// ---------------------------------------------------------------------------

export interface M428Knot {
  readonly probeId: string;
  readonly role: string;
  readonly split: string;
  readonly abscissa: number;
  readonly response: number;
  readonly state: M428Vector;
  readonly exactnessVerified: boolean;
  readonly recordSha256: string;
}

export interface M428Segment {
  readonly fromProbeId: string;
  readonly toProbeId: string;
  readonly fromAbscissa: number;
  readonly toAbscissa: number;
  readonly slope: number;
}

export type M428KneeReason = "SLOPE_SIGN_CHANGE" | "SLOPE_MAGNITUDE_RATIO";

export interface M428Knee {
  readonly probeId: string;
  readonly abscissa: number;
  readonly response: number;
  readonly leftSlope: number;
  readonly rightSlope: number;
  readonly slopeMagnitudeRatio: number;
  readonly reasons: readonly M428KneeReason[];
  readonly leftRegimeValue: number;
  readonly rightRegimeValue: number;
  readonly continuityGap: number;
  readonly continuous: boolean;
}

export interface M428Regime {
  readonly regimeId: string;
  readonly regimeIndex: number;
  readonly startProbeId: string;
  readonly endProbeId: string;
  readonly startAbscissa: number;
  readonly endAbscissa: number;
  readonly startResponse: number;
  readonly endResponse: number;
  readonly chordSlope: number;
  readonly chordIntercept: number;
  readonly knotCount: number;
  readonly maxInteriorDeviationFromChord: number;
  readonly componentBox: Readonly<Record<(typeof M428_COMPONENTS)[number], readonly [number, number]>>;
  readonly regimeSha256: string;
}

export interface M428ClassPartition {
  readonly classId: string;
  readonly substrate: "CPU_LIVE";
  readonly abscissaDefinition: "M393_SURFACE_COORDINATE_UNCLIPPED";
  readonly responseDefinition: "CPU_LIVE_DETERMINISTIC_COST_RATIO_VS_CLASS_BASELINE";
  readonly knots: readonly M428Knot[];
  readonly segments: readonly M428Segment[];
  readonly knees: readonly M428Knee[];
  readonly regimes: readonly M428Regime[];
  readonly regimeCount: number;
  readonly kneeCount: number;
  readonly singleLinearRegime: boolean;
  readonly allKnotsExact: boolean;
  readonly allKneesContinuous: boolean;
  readonly interpolantContinuousAtAllKnots: boolean;
  readonly interpolantExactAtAllKnots: boolean;
  readonly regimeChordRmse: number;
  readonly singleChordRmse: number;
  readonly piecewiseInterpolantRmse: number;
  readonly m373EndpointAnchorsMatched: boolean;
  readonly partitionSha256: string;
}

function rmseOf(errors: readonly number[]): number {
  if (errors.length === 0) return 0;
  return Math.sqrt(errors.reduce((a, e) => a + e * e, 0) / errors.length);
}

function lineValue(slope: number, intercept: number, s: number): number {
  return slope * s + intercept;
}

/** Piecewise-linear interpolant through consecutive measured knots (clamped outside the domain). */
export function evaluatePiecewiseInterpolant(knots: readonly M428Knot[], s: number): number {
  if (knots.length === 0) throw new Error("M428: no knots");
  if (s <= knots[0].abscissa) return knots[0].response;
  const last = knots[knots.length - 1];
  if (s >= last.abscissa) return last.response;
  for (let k = 0; k + 1 < knots.length; k++) {
    const a = knots[k];
    const b = knots[k + 1];
    if (s >= a.abscissa && s <= b.abscissa) {
      const t = (s - a.abscissa) / (b.abscissa - a.abscissa);
      return a.response + t * (b.response - a.response);
    }
  }
  return last.response;
}

export function partitionClass(classId: string, probes: readonly ProbeRecord[], m373Anchors: ReadonlyMap<string, number>): M428ClassPartition {
  const sorted = [...probes].sort((a, b) => a.surfaceCoordinate - b.surfaceCoordinate || a.probeId.localeCompare(b.probeId));
  const knots: M428Knot[] = [];
  for (const p of sorted) {
    const prev = knots[knots.length - 1];
    if (prev !== undefined && !(p.surfaceCoordinate > prev.abscissa)) {
      throw new Error("M428: duplicate abscissa in class " + classId + " at " + p.probeId);
    }
    knots.push({
      probeId: p.probeId,
      role: p.role,
      split: p.split,
      abscissa: p.surfaceCoordinate,
      response: p.liveCostRatio,
      state: p.state,
      exactnessVerified: p.exactnessVerified,
      recordSha256: p.recordSha256,
    });
  }
  if (knots.length < 3) throw new Error("M428: class " + classId + " needs at least 3 measured knots");

  const segments: M428Segment[] = [];
  for (let k = 0; k + 1 < knots.length; k++) {
    segments.push({
      fromProbeId: knots[k].probeId,
      toProbeId: knots[k + 1].probeId,
      fromAbscissa: knots[k].abscissa,
      toAbscissa: knots[k + 1].abscissa,
      slope: round12((knots[k + 1].response - knots[k].response) / (knots[k + 1].abscissa - knots[k].abscissa)),
    });
  }

  // Knee detection on interior knots.
  const kneeIdx: number[] = [];
  const kneeInfo = new Map<number, { left: number; right: number; rel: number; reasons: M428KneeReason[] }>();
  for (let k = 1; k + 1 < knots.length; k++) {
    const left = segments[k - 1].slope;
    const right = segments[k].slope;
    const aL = Math.abs(left);
    const aR = Math.abs(right);
    const ratio = Math.max(aL, aR) / Math.max(Math.min(aL, aR), 1e-15);
    const reasons: M428KneeReason[] = [];
    if (left * right < 0) reasons.push("SLOPE_SIGN_CHANGE");
    if (ratio >= M428_KNEE_SLOPE_MAGNITUDE_RATIO) reasons.push("SLOPE_MAGNITUDE_RATIO");
    if (reasons.length > 0) {
      kneeIdx.push(k);
      kneeInfo.set(k, { left, right, rel: ratio, reasons });
    }
  }

  const boundaries = [0, ...kneeIdx, knots.length - 1];
  const regimes: M428Regime[] = [];
  for (let r = 0; r + 1 < boundaries.length; r++) {
    const a = knots[boundaries[r]];
    const b = knots[boundaries[r + 1]];
    const slope = (b.response - a.response) / (b.abscissa - a.abscissa);
    const intercept = a.response - slope * a.abscissa;
    const inside = knots.slice(boundaries[r], boundaries[r + 1] + 1);
    const dev = Math.max(...inside.map((q) => Math.abs(q.response - lineValue(slope, intercept, q.abscissa))));
    const box = {} as Record<(typeof M428_COMPONENTS)[number], readonly [number, number]>;
    for (let c = 0; c < 5; c++) {
      const vals = inside.map((q) => q.state[c]);
      box[M428_COMPONENTS[c]] = [round12(Math.min(...vals)), round12(Math.max(...vals))];
    }
    const body = {
      regimeId: "m428-" + classId + "-regime-" + r,
      regimeIndex: r,
      startProbeId: a.probeId,
      endProbeId: b.probeId,
      startAbscissa: a.abscissa,
      endAbscissa: b.abscissa,
      startResponse: a.response,
      endResponse: b.response,
      chordSlope: round12(slope),
      chordIntercept: round12(intercept),
      knotCount: inside.length,
      maxInteriorDeviationFromChord: round12(dev),
      componentBox: box,
    };
    regimes.push({ ...body, regimeSha256: canonicalSha256(body) });
  }

  const knees: M428Knee[] = kneeIdx.map((k, j) => {
    const info = kneeInfo.get(k);
    if (info === undefined) throw new Error("M428: knee info missing");
    const leftRegime = regimes[j];
    const rightRegime = regimes[j + 1];
    const lv = lineValue(leftRegime.chordSlope, leftRegime.chordIntercept, knots[k].abscissa);
    const rv = lineValue(rightRegime.chordSlope, rightRegime.chordIntercept, knots[k].abscissa);
    const gap = Math.max(Math.abs(lv - rv), Math.abs(lv - knots[k].response), Math.abs(rv - knots[k].response));
    return {
      probeId: knots[k].probeId,
      abscissa: knots[k].abscissa,
      response: knots[k].response,
      leftSlope: info.left,
      rightSlope: info.right,
      slopeMagnitudeRatio: round12(info.rel),
      reasons: info.reasons,
      leftRegimeValue: round12(lv),
      rightRegimeValue: round12(rv),
      continuityGap: round12(gap),
      continuous: gap <= M428_CONTINUITY_TOLERANCE,
    };
  });

  // Interpolant continuity and exactness at every knot (left and right limits equal the measured value).
  let interpContinuous = true;
  let interpExact = true;
  for (const q of knots) {
    const v = evaluatePiecewiseInterpolant(knots, q.abscissa);
    if (Math.abs(v - q.response) > M428_CONTINUITY_TOLERANCE) interpExact = false;
    const eps = 1e-7;
    const vl = q.abscissa > knots[0].abscissa ? evaluatePiecewiseInterpolant(knots, q.abscissa - eps) : v;
    const vr = q.abscissa < knots[knots.length - 1].abscissa ? evaluatePiecewiseInterpolant(knots, q.abscissa + eps) : v;
    if (Math.abs(vl - vr) > 1e-5) interpContinuous = false;
  }

  const regimeChordErrors = knots.map((q) => {
    const reg = regimes.find((g) => q.abscissa >= g.startAbscissa && q.abscissa <= g.endAbscissa) ?? regimes[regimes.length - 1];
    return q.response - lineValue(reg.chordSlope, reg.chordIntercept, q.abscissa);
  });
  const first = knots[0];
  const last = knots[knots.length - 1];
  const singleSlope = (last.response - first.response) / (last.abscissa - first.abscissa);
  const singleIntercept = first.response - singleSlope * first.abscissa;
  const singleErrors = knots.map((q) => q.response - lineValue(singleSlope, singleIntercept, q.abscissa));
  const interpErrors = knots.map((q) => q.response - evaluatePiecewiseInterpolant(knots, q.abscissa));

  const baseAnchor = m373Anchors.get(classId + ":baseline");
  const structAnchor = m373Anchors.get(classId + ":structured");
  const baseProbe = probes.find((p) => p.role === "BASELINE");
  const structProbe = probes.find((p) => p.role === "M254_STRUCTURED");
  const anchorsMatched =
    baseAnchor !== undefined &&
    structAnchor !== undefined &&
    baseProbe !== undefined &&
    structProbe !== undefined &&
    Math.abs(baseProbe.liveCostRatio - baseAnchor) <= 1e-12 &&
    Math.abs(structProbe.liveCostRatio - structAnchor) <= 1e-12;

  const body = {
    classId,
    substrate: "CPU_LIVE" as const,
    abscissaDefinition: "M393_SURFACE_COORDINATE_UNCLIPPED" as const,
    responseDefinition: "CPU_LIVE_DETERMINISTIC_COST_RATIO_VS_CLASS_BASELINE" as const,
    knots,
    segments,
    knees,
    regimes,
    regimeCount: regimes.length,
    kneeCount: knees.length,
    singleLinearRegime: knees.length === 0,
    allKnotsExact: knots.every((q) => q.exactnessVerified),
    allKneesContinuous: knees.every((k) => k.continuous),
    interpolantContinuousAtAllKnots: interpContinuous,
    interpolantExactAtAllKnots: interpExact,
    regimeChordRmse: round12(rmseOf(regimeChordErrors)),
    singleChordRmse: round12(rmseOf(singleErrors)),
    piecewiseInterpolantRmse: round12(rmseOf(interpErrors)),
    m373EndpointAnchorsMatched: anchorsMatched,
  };
  return { ...body, partitionSha256: canonicalSha256(body) };
}

// ---------------------------------------------------------------------------
// Claim validation (fail-closed)
// ---------------------------------------------------------------------------

export function validatePartitionClaim(claim: unknown): { ok: boolean; rejectionCodes: string[] } {
  if (claim === null || typeof claim !== "object" || Array.isArray(claim)) return { ok: false, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] };
  const c = claim as Record<string, unknown>;
  const codes: string[] = [];
  if (c.virtualMaterialModel !== true) codes.push("REJECTED_VIRTUAL_MATERIAL_FLAG_MISSING");
  if (c.physicalSiliconRequired !== false) codes.push("REJECTED_PHYSICAL_SILICON_REQUIRED");
  if (c.virtualSiliconMode !== "SIMULATION_ONLY") codes.push("REJECTED_NOT_SIMULATION_ONLY");
  if (c.canOverrideCpuGate !== false) codes.push("REJECTED_CPU_GATE_OVERRIDE");
  if (c.evidenceOnly !== true) codes.push("REJECTED_NOT_EVIDENCE_ONLY");
  if (c.physicalMaterial === true || c.physicalHardwareMeasured === true || c.gpuMeasured === true) codes.push("REJECTED_PHYSICAL_HARDWARE_CLAIM");
  if (c.substrate !== undefined && c.substrate !== "CPU_LIVE") codes.push("REJECTED_NON_CPU_LIVE_SUBSTRATE");
  return { ok: codes.length === 0, rejectionCodes: codes };
}

export function basePartitionClaim(): Record<string, unknown> {
  return {
    virtualMaterialModel: true,
    physicalSiliconRequired: false,
    virtualSiliconMode: "SIMULATION_ONLY",
    canOverrideCpuGate: false,
    evidenceOnly: true,
    substrate: "CPU_LIVE",
  };
}

export interface M428AdversarialProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

export function runM428AdversarialProbes(): M428AdversarialProbeResult[] {
  const good = basePartitionClaim();
  const probes: Array<{ id: string; description: string; claim: unknown }> = [
    { id: "ADV428_1", description: "virtualMaterialModel omitted", claim: { ...good, virtualMaterialModel: undefined } },
    { id: "ADV428_2", description: "physicalSiliconRequired true", claim: { ...good, physicalSiliconRequired: true } },
    { id: "ADV428_3", description: "mode claimed live", claim: { ...good, virtualSiliconMode: "CPU_LIVE" } },
    { id: "ADV428_4", description: "canOverrideCpuGate true", claim: { ...good, canOverrideCpuGate: true } },
    { id: "ADV428_5", description: "evidenceOnly false", claim: { ...good, evidenceOnly: false } },
    { id: "ADV428_6", description: "claimed as a physical material", claim: { ...good, physicalMaterial: true } },
    { id: "ADV428_7", description: "physical hardware measurement claimed", claim: { ...good, physicalHardwareMeasured: true } },
    { id: "ADV428_8", description: "GPU measurement claimed", claim: { ...good, gpuMeasured: true } },
    { id: "ADV428_9", description: "non CPU_LIVE substrate", claim: { ...good, substrate: "GPU" } },
    { id: "ADV428_10", description: "null claim", claim: null },
  ];
  const out = probes.map((p) => {
    const v = validatePartitionClaim(p.claim);
    return { probeId: p.id, description: p.description, rejectedFailClosed: !v.ok, rejectionCodes: v.rejectionCodes };
  });
  out.push({ probeId: "ADV428_0", description: "valid claim accepted (control)", rejectedFailClosed: validatePartitionClaim(good).ok, rejectionCodes: [] });
  return out;
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M428Manifest {
  readonly contract: typeof M428_CONTRACT;
  readonly milestone: typeof M428_MILESTONE;
  readonly prPosition: typeof M428_PR_POSITION;
  readonly pass: typeof M428_PASS;
  readonly sequence: typeof M428_SEQUENCE;
  readonly modelName: typeof M428_MODEL_NAME;
  readonly components: typeof M428_COMPONENTS;
  readonly newFiles: readonly string[];
  readonly kneeRule: string;
  readonly kneeSlopeMagnitudeRatioThreshold: number;
  readonly sources: Readonly<{
    m393Contract: string;
    m393EstimatorManifestSha256: string;
    m373Contract: string;
    m373ObservationManifestSha256: string;
    m373ObservationManifestVerified: boolean;
    m254SuiteManifestSha256: string;
    substrate: "CPU_LIVE";
    liveImported: true;
  }>;
  readonly partitions: readonly M428ClassPartition[];
  readonly classCount: number;
  readonly totalKnots: number;
  readonly totalKnees: number;
  readonly totalRegimes: number;
  readonly classesWithSingleLinearRegime: readonly string[];
  readonly allKnotsExact: boolean;
  readonly allKneesContinuous: boolean;
  readonly allInterpolantsContinuous: boolean;
  readonly allM373EndpointAnchorsMatched: boolean;
  readonly wallClockExcludedFromDigest: true;
  readonly adversarialProbes: readonly M428AdversarialProbeResult[];
  readonly adversarialAllRejected: boolean;
  readonly honesty: M428HonestyBlock;
  readonly honestyFooter: typeof M428_HONESTY_FOOTER;
  readonly m428PiecewiseLinearRegimePartitionerManifestSha256: string;
}

export function buildM428PiecewiseLinearRegimePartitionerManifest(): M428Manifest {
  const m393 = runM393InteriorEstimator();
  const m373 = runM373ObservationAdapter();
  const anchors = new Map<string, number>();
  for (const o of m373.observations) anchors.set(o.classId + ":" + o.schedule, o.observedCostRatio);
  const classIds = [...new Set(m393.probes.map((p) => p.classId as string))].sort();
  const partitions = classIds.map((c) => partitionClass(c, m393.probes.filter((p) => (p.classId as string) === c), anchors));
  const probes = runM428AdversarialProbes();
  const body = {
    contract: M428_CONTRACT,
    milestone: M428_MILESTONE,
    prPosition: M428_PR_POSITION,
    pass: M428_PASS,
    sequence: M428_SEQUENCE,
    modelName: M428_MODEL_NAME,
    components: M428_COMPONENTS,
    newFiles: M428_NEW_FILES,
    kneeRule:
      "Interior measured knot k is a yield knee when the adjacent CPU_LIVE segment slopes change sign or have a slope-magnitude ratio of at least the declared threshold (a localized break, not gradual curvature).",
    kneeSlopeMagnitudeRatioThreshold: M428_KNEE_SLOPE_MAGNITUDE_RATIO,
    sources: {
      m393Contract: M393_CONTRACT as string,
      m393EstimatorManifestSha256: m393.m393EstimatorManifestSha256,
      m373Contract: M373_CONTRACT as string,
      m373ObservationManifestSha256: m373.m373ObservationManifestSha256,
      m373ObservationManifestVerified: verifyM373ObservationManifest(m373).ok,
      m254SuiteManifestSha256: m373.source.suiteManifestSha256,
      substrate: "CPU_LIVE" as const,
      liveImported: true as const,
    },
    partitions,
    classCount: partitions.length,
    totalKnots: partitions.reduce((a, p) => a + p.knots.length, 0),
    totalKnees: partitions.reduce((a, p) => a + p.kneeCount, 0),
    totalRegimes: partitions.reduce((a, p) => a + p.regimeCount, 0),
    classesWithSingleLinearRegime: partitions.filter((p) => p.singleLinearRegime).map((p) => p.classId),
    allKnotsExact: partitions.every((p) => p.allKnotsExact),
    allKneesContinuous: partitions.every((p) => p.allKneesContinuous),
    allInterpolantsContinuous: partitions.every((p) => p.interpolantContinuousAtAllKnots && p.interpolantExactAtAllKnots),
    allM373EndpointAnchorsMatched: partitions.every((p) => p.m373EndpointAnchorsMatched),
    wallClockExcludedFromDigest: true as const,
    adversarialProbes: probes,
    adversarialAllRejected: probes.every((p) => p.rejectedFailClosed),
    honesty: M428_HONESTY,
    honestyFooter: M428_HONESTY_FOOTER,
  };
  return { ...body, m428PiecewiseLinearRegimePartitionerManifestSha256: canonicalSha256(body) };
}

export interface M428ManifestVerification {
  readonly verified: boolean;
  readonly rejectionCodes: readonly string[];
}

export function verifyM428Manifest(candidate: unknown): M428ManifestVerification {
  if (candidate === null || typeof candidate !== "object" || Array.isArray(candidate)) return { verified: false, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] };
  const c = candidate as Record<string, unknown>;
  const codes: string[] = [];
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(c)) if (k !== "m428PiecewiseLinearRegimePartitionerManifestSha256") body[k] = c[k];
  if (c.m428PiecewiseLinearRegimePartitionerManifestSha256 !== canonicalSha256(body)) codes.push("REJECTED_DIGEST_MISMATCH");
  if (c.contract !== M428_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  const h = c.honesty as Record<string, unknown> | undefined;
  if (
    !h ||
    h.canOverrideCpuGate !== false ||
    h.virtualMaterialModel !== true ||
    h.physicalSiliconRequired !== false ||
    h.virtualSiliconMode !== "SIMULATION_ONLY" ||
    h.evidenceOnly !== true ||
    h.fabricatedPhysicalHardwareClaims !== false
  ) {
    codes.push("REJECTED_HONESTY_INVARIANT_VIOLATION");
  }
  const parts = Array.isArray(c.partitions) ? (c.partitions as Array<Record<string, unknown>>) : [];
  if (parts.length !== 4 || parts.some((p) => p.substrate !== "CPU_LIVE" || p.allKneesContinuous !== true)) codes.push("REJECTED_PARTITION_INVARIANT_VIOLATION");
  if (c.adversarialAllRejected !== true || c.allKnotsExact !== true) codes.push("REJECTED_GATE_NOT_PASSED");
  const src = c.sources as Record<string, unknown> | undefined;
  if (!src || src.substrate !== "CPU_LIVE" || src.m373ObservationManifestVerified !== true) codes.push("REJECTED_SOURCE_NOT_VERIFIED_CPU_LIVE");
  return { verified: codes.length === 0, rejectionCodes: codes };
}
