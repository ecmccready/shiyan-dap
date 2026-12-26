/**
 * M431 Asymptotic Regime Transition & Yield-Cliff Blender
 * (aethel.equivalent-linear-material.m431-asymptotic-regime-blender/1).
 * PR 4 of 20 in the M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine
 * sequential additive rollout (Pass 1).
 *
 * Asymptotic matching connects two locally linear descriptions of a nonlinear response:
 *   small-strain (low-load) asymptote   L_low(s)  = line through the first two measured CPU_LIVE knots
 *   high-load (saturation) asymptote    L_high(s) = line through the last two measured CPU_LIVE knots
 * through a smooth transition weight
 *   w(s) = smoothstep((s - a) / (b - a)),  smoothstep(t) = 3t^2 - 2t^3 on [0, 1], clamped outside,
 *   B(s) = (1 - w(s)) L_low(s) + w(s) L_high(s).
 * The transition window [a, b] is centred on the first measured yield knee (slope sign change or
 * slope-magnitude ratio >= 4 between adjacent CPU_LIVE segments). When a class has no measured knee
 * (a single linear regime), w = 0 and the blend is exactly the small-strain line.
 *
 * Because B is a convex combination of the two asymptotes it always lies between them, so it cannot
 * overshoot beyond the asymptotes the way an unconstrained global polynomial fit can. The module
 * measures, on a dense grid, how far the blend and a global quadratic least-squares fit leave the
 * range of the two neighbouring measured knots (local overshoot).
 *
 * The high-load asymptote is a measured CPU_LIVE tail trend, not an external hardware ceiling:
 * noExternalCeilingAssumed: true.
 *
 * Live imports: M393 interior estimator (CPU_LIVE probes). In-sample descriptive only; held-out
 * promotion against pure linear and global nonlinear is deferred to Pass 2.
 *
 * Honesty: SIMULATION_ONLY. virtualMaterialModel: true, physicalSiliconRequired: false,
 * canOverrideCpuGate: false.
 */
import { createHash } from "node:crypto";
import {
  M393_CONTRACT,
  runM393InteriorEstimator,
  type ProbeRecord,
} from "../nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator";

export const M431_CONTRACT = "aethel.equivalent-linear-material.m431-asymptotic-regime-blender/1" as const;
export const M431_MILESTONE = "M431" as const;
export const M431_PR_POSITION = "PR 4 of 20" as const;
export const M431_PASS = "PASS_1_EQUIVALENT_LINEAR_CORE" as const;
export const M431_SEQUENCE =
  "M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine Sequential Additive Rollout" as const;
export const M431_MODEL_NAME = "ASYMPTOTIC_REGIME_TRANSITION_YIELD_CLIFF_BLENDER" as const;

export const M431_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/equivalent-linear-material/m431-asymptotic-regime-blender.ts",
  "scripts/check-m431-asymptotic-regime-blender.ts",
]);

export const M431_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export interface M431HonestyBlock {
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

export const M431_HONESTY: M431HonestyBlock = Object.freeze({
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

export const M431_KNEE_SLOPE_MAGNITUDE_RATIO = 4 as const;
export const M431_GRID_POINTS_PER_SEGMENT = 20 as const;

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

export interface M431Knot {
  readonly probeId: string;
  readonly abscissa: number;
  readonly response: number;
  readonly split: string;
}

export interface M431Line {
  readonly slope: number;
  readonly intercept: number;
  readonly fromProbeId: string;
  readonly toProbeId: string;
}

export function lineAt(l: M431Line, s: number): number {
  return l.slope * s + l.intercept;
}

function lineThrough(p: M431Knot, q: M431Knot): M431Line {
  const slope = (q.response - p.response) / (q.abscissa - p.abscissa);
  return { slope, intercept: p.response - slope * p.abscissa, fromProbeId: p.probeId, toProbeId: q.probeId };
}

export function smoothstep(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return t * t * (3 - 2 * t);
}

export interface M431BlendSpec {
  readonly lowAsymptote: M431Line;
  readonly highAsymptote: M431Line;
  readonly transitionStart: number;
  readonly transitionEnd: number;
  readonly hasKnee: boolean;
}

export function blendWeight(spec: M431BlendSpec, s: number): number {
  if (!spec.hasKnee) return 0;
  return smoothstep((s - spec.transitionStart) / (spec.transitionEnd - spec.transitionStart));
}

export function blendAt(spec: M431BlendSpec, s: number): number {
  const w = blendWeight(spec, s);
  return (1 - w) * lineAt(spec.lowAsymptote, s) + w * lineAt(spec.highAsymptote, s);
}

function detectKnees(knots: readonly M431Knot[]): number[] {
  const slopes: number[] = [];
  for (let k = 0; k + 1 < knots.length; k++) slopes.push((knots[k + 1].response - knots[k].response) / (knots[k + 1].abscissa - knots[k].abscissa));
  const knees: number[] = [];
  for (let k = 1; k + 1 < knots.length; k++) {
    const l = slopes[k - 1];
    const r = slopes[k];
    const ratio = Math.max(Math.abs(l), Math.abs(r)) / Math.max(Math.min(Math.abs(l), Math.abs(r)), 1e-15);
    if (l * r < 0 || ratio >= M431_KNEE_SLOPE_MAGNITUDE_RATIO) knees.push(k);
  }
  return knees;
}

/** Global quadratic least-squares fit y = c0 + c1 s + c2 s^2 (normal equations, solved by elimination). */
export function quadraticFit(knots: readonly M431Knot[]): readonly [number, number, number] {
  const a: number[][] = [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ];
  for (const k of knots) {
    const p = [1, k.abscissa, k.abscissa * k.abscissa];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) a[i][j] += p[i] * p[j];
      a[i][3] += p[i] * k.response;
    }
  }
  for (let col = 0; col < 3; col++) {
    let piv = col;
    for (let r = col + 1; r < 3; r++) if (Math.abs(a[r][col]) > Math.abs(a[piv][col])) piv = r;
    const tmp = a[col];
    a[col] = a[piv];
    a[piv] = tmp;
    for (let r = 0; r < 3; r++) {
      if (r === col) continue;
      const f = a[r][col] / a[col][col];
      for (let c = col; c < 4; c++) a[r][c] -= f * a[col][c];
    }
  }
  return [a[0][3] / a[0][0], a[1][3] / a[1][1], a[2][3] / a[2][2]];
}

function rmseOf(e: readonly number[]): number {
  return e.length === 0 ? 0 : Math.sqrt(e.reduce((acc, v) => acc + v * v, 0) / e.length);
}

export interface M431ClassBlend {
  readonly classId: string;
  readonly substrate: "CPU_LIVE";
  readonly knots: readonly M431Knot[];
  readonly kneeAbscissae: readonly number[];
  readonly firstKneeAbscissa: number | null;
  readonly hasKnee: boolean;
  readonly lowAsymptote: M431Line;
  readonly highAsymptote: M431Line;
  readonly transitionStart: number;
  readonly transitionEnd: number;
  readonly lowAsymptoteRecoveredBeforeTransition: boolean;
  readonly highAsymptoteRecoveredAfterTransition: boolean;
  readonly blendWithinAsymptoteEnvelopeEverywhere: boolean;
  readonly maxBlendConvexityViolation: number;
  readonly gridPointCount: number;
  readonly blendLocalOvershootMax: number;
  readonly quadraticLocalOvershootMax: number;
  readonly blendOvershootsLessThanQuadratic: boolean;
  readonly inSampleRmseBlend: number;
  readonly inSampleRmseLowAsymptote: number;
  readonly inSampleRmseHighAsymptote: number;
  readonly inSampleRmseQuadratic: number;
  readonly quadraticCoefficients: readonly [number, number, number];
  readonly noExternalCeilingAssumed: true;
  readonly blendSha256: string;
}

export function blendClass(classId: string, probes: readonly ProbeRecord[]): M431ClassBlend {
  const knots: M431Knot[] = [...probes]
    .sort((a, b) => a.surfaceCoordinate - b.surfaceCoordinate || a.probeId.localeCompare(b.probeId))
    .map((p) => ({ probeId: p.probeId, abscissa: p.surfaceCoordinate, response: p.liveCostRatio, split: p.split }));
  if (knots.length < 4) throw new Error("M431: class " + classId + " needs at least 4 knots");
  const kneeIdx = detectKnees(knots);
  const hasKnee = kneeIdx.length > 0;
  const low = lineThrough(knots[0], knots[1]);
  const high = lineThrough(knots[knots.length - 2], knots[knots.length - 1]);
  let a = knots[0].abscissa;
  let b = knots[knots.length - 1].abscissa;
  if (hasKnee) {
    const k = kneeIdx[0];
    a = knots[k - 1].abscissa;
    b = knots[Math.min(k + 1, knots.length - 1)].abscissa;
    if (!(b > a)) throw new Error("M431: degenerate transition window");
  }
  const spec: M431BlendSpec = { lowAsymptote: low, highAsymptote: high, transitionStart: a, transitionEnd: b, hasKnee };

  // Asymptote recovery.
  let lowRecovered = true;
  let highRecovered = true;
  for (let g = 0; g <= 50; g++) {
    const sL = knots[0].abscissa + ((hasKnee ? a : b) - knots[0].abscissa) * (g / 50);
    if (Math.abs(blendAt(spec, sL) - lineAt(low, sL)) > 1e-12) lowRecovered = false;
    if (hasKnee) {
      const sH = b + (knots[knots.length - 1].abscissa - b) * (g / 50);
      if (Math.abs(blendAt(spec, sH) - lineAt(high, sH)) > 1e-12) highRecovered = false;
    }
  }
  if (!hasKnee) highRecovered = true; // no transition: the single linear regime is the small-strain line throughout

  // Dense grid.
  const grid: number[] = [];
  for (let k = 0; k + 1 < knots.length; k++) {
    for (let g = 0; g < M431_GRID_POINTS_PER_SEGMENT; g++) {
      grid.push(knots[k].abscissa + ((knots[k + 1].abscissa - knots[k].abscissa) * g) / M431_GRID_POINTS_PER_SEGMENT);
    }
  }
  grid.push(knots[knots.length - 1].abscissa);

  let convexViol = 0;
  for (const s of grid) {
    const v = blendAt(spec, s);
    const lo = Math.min(lineAt(low, s), lineAt(high, s));
    const hi = Math.max(lineAt(low, s), lineAt(high, s));
    convexViol = Math.max(convexViol, lo - v, v - hi);
  }

  const quad = quadraticFit(knots);
  const quadAt = (s: number): number => quad[0] + quad[1] * s + quad[2] * s * s;
  let blendOver = 0;
  let quadOver = 0;
  for (const s of grid) {
    let seg = 0;
    while (seg + 2 < knots.length && s > knots[seg + 1].abscissa) seg++;
    const lo = Math.min(knots[seg].response, knots[seg + 1].response);
    const hi = Math.max(knots[seg].response, knots[seg + 1].response);
    const vb = blendAt(spec, s);
    const vq = quadAt(s);
    blendOver = Math.max(blendOver, lo - vb, vb - hi, 0);
    quadOver = Math.max(quadOver, lo - vq, vq - hi, 0);
  }

  const body = {
    classId,
    substrate: "CPU_LIVE" as const,
    knots,
    kneeAbscissae: kneeIdx.map((k) => knots[k].abscissa),
    firstKneeAbscissa: hasKnee ? knots[kneeIdx[0]].abscissa : null,
    hasKnee,
    lowAsymptote: { ...low, slope: round12(low.slope), intercept: round12(low.intercept) },
    highAsymptote: { ...high, slope: round12(high.slope), intercept: round12(high.intercept) },
    transitionStart: a,
    transitionEnd: b,
    lowAsymptoteRecoveredBeforeTransition: lowRecovered,
    highAsymptoteRecoveredAfterTransition: highRecovered,
    blendWithinAsymptoteEnvelopeEverywhere: convexViol <= 1e-12,
    maxBlendConvexityViolation: round12(Math.max(convexViol, 0)),
    gridPointCount: grid.length,
    blendLocalOvershootMax: round12(blendOver),
    quadraticLocalOvershootMax: round12(quadOver),
    blendOvershootsLessThanQuadratic: blendOver < quadOver,
    inSampleRmseBlend: round12(rmseOf(knots.map((k) => k.response - blendAt(spec, k.abscissa)))),
    inSampleRmseLowAsymptote: round12(rmseOf(knots.map((k) => k.response - lineAt(low, k.abscissa)))),
    inSampleRmseHighAsymptote: round12(rmseOf(knots.map((k) => k.response - lineAt(high, k.abscissa)))),
    inSampleRmseQuadratic: round12(rmseOf(knots.map((k) => k.response - quadAt(k.abscissa)))),
    quadraticCoefficients: [round12(quad[0]), round12(quad[1]), round12(quad[2])] as const,
    noExternalCeilingAssumed: true as const,
  };
  return { ...body, blendSha256: canonicalSha256(body) };
}

// ---------------------------------------------------------------------------
// Claim validation
// ---------------------------------------------------------------------------

export function validateBlendClaim(claim: unknown): { ok: boolean; rejectionCodes: string[] } {
  if (claim === null || typeof claim !== "object" || Array.isArray(claim)) return { ok: false, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] };
  const c = claim as Record<string, unknown>;
  const codes: string[] = [];
  if (c.virtualMaterialModel !== true) codes.push("REJECTED_VIRTUAL_MATERIAL_FLAG_MISSING");
  if (c.physicalSiliconRequired !== false) codes.push("REJECTED_PHYSICAL_SILICON_REQUIRED");
  if (c.virtualSiliconMode !== "SIMULATION_ONLY") codes.push("REJECTED_NOT_SIMULATION_ONLY");
  if (c.canOverrideCpuGate !== false) codes.push("REJECTED_CPU_GATE_OVERRIDE");
  if (c.evidenceOnly !== true) codes.push("REJECTED_NOT_EVIDENCE_ONLY");
  if (c.noExternalCeilingAssumed !== true) codes.push("REJECTED_EXTERNAL_CEILING_ASSUMED");
  if (c.physicalMaterial === true || c.gpuMeasured === true || c.hardwareCeilingMeasured === true) codes.push("REJECTED_PHYSICAL_HARDWARE_CLAIM");
  return { ok: codes.length === 0, rejectionCodes: codes };
}

export function baseBlendClaim(): Record<string, unknown> {
  return {
    virtualMaterialModel: true,
    physicalSiliconRequired: false,
    virtualSiliconMode: "SIMULATION_ONLY",
    canOverrideCpuGate: false,
    evidenceOnly: true,
    noExternalCeilingAssumed: true,
  };
}

export interface M431AdversarialProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

export function runM431AdversarialProbes(): M431AdversarialProbeResult[] {
  const good = baseBlendClaim();
  const probes: Array<{ id: string; description: string; claim: unknown }> = [
    { id: "ADV431_1", description: "virtualMaterialModel omitted", claim: { ...good, virtualMaterialModel: undefined } },
    { id: "ADV431_2", description: "physicalSiliconRequired true", claim: { ...good, physicalSiliconRequired: true } },
    { id: "ADV431_3", description: "mode claimed live", claim: { ...good, virtualSiliconMode: "CPU_LIVE" } },
    { id: "ADV431_4", description: "canOverrideCpuGate true", claim: { ...good, canOverrideCpuGate: true } },
    { id: "ADV431_5", description: "evidenceOnly false", claim: { ...good, evidenceOnly: false } },
    { id: "ADV431_6", description: "external ceiling assumed", claim: { ...good, noExternalCeilingAssumed: false } },
    { id: "ADV431_7", description: "external ceiling flag omitted", claim: { ...good, noExternalCeilingAssumed: undefined } },
    { id: "ADV431_8", description: "claimed as a physical material", claim: { ...good, physicalMaterial: true } },
    { id: "ADV431_9", description: "GPU measurement claimed", claim: { ...good, gpuMeasured: true } },
    { id: "ADV431_10", description: "hardware ceiling measurement claimed", claim: { ...good, hardwareCeilingMeasured: true } },
    { id: "ADV431_11", description: "null claim", claim: null },
  ];
  const out = probes.map((p) => {
    const v = validateBlendClaim(p.claim);
    return { probeId: p.id, description: p.description, rejectedFailClosed: !v.ok, rejectionCodes: v.rejectionCodes };
  });
  out.push({ probeId: "ADV431_0", description: "valid claim accepted (control)", rejectedFailClosed: validateBlendClaim(good).ok, rejectionCodes: [] });
  return out;
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M431Manifest {
  readonly contract: typeof M431_CONTRACT;
  readonly milestone: typeof M431_MILESTONE;
  readonly prPosition: typeof M431_PR_POSITION;
  readonly pass: typeof M431_PASS;
  readonly sequence: typeof M431_SEQUENCE;
  readonly modelName: typeof M431_MODEL_NAME;
  readonly newFiles: readonly string[];
  readonly blendDefinition: string;
  readonly kneeSlopeMagnitudeRatioThreshold: number;
  readonly sources: Readonly<{ m393Contract: string; m393EstimatorManifestSha256: string; substrate: "CPU_LIVE"; liveImported: true }>;
  readonly classes: readonly M431ClassBlend[];
  readonly classCount: number;
  readonly allAsymptotesRecovered: boolean;
  readonly allBlendsWithinAsymptoteEnvelope: boolean;
  readonly classesWhereBlendOvershootsLessThanQuadratic: number;
  readonly evaluationScope: "IN_SAMPLE_DESCRIPTIVE_ONLY";
  readonly wallClockExcludedFromDigest: true;
  readonly adversarialProbes: readonly M431AdversarialProbeResult[];
  readonly adversarialAllRejected: boolean;
  readonly honesty: M431HonestyBlock;
  readonly honestyFooter: typeof M431_HONESTY_FOOTER;
  readonly m431AsymptoticRegimeBlenderManifestSha256: string;
}

export function buildM431AsymptoticRegimeBlenderManifest(): M431Manifest {
  const m393 = runM393InteriorEstimator();
  const classIds = [...new Set(m393.probes.map((p) => p.classId as string))].sort();
  const classes = classIds.map((c) => blendClass(c, m393.probes.filter((p) => (p.classId as string) === c)));
  const probes = runM431AdversarialProbes();
  const body = {
    contract: M431_CONTRACT,
    milestone: M431_MILESTONE,
    prPosition: M431_PR_POSITION,
    pass: M431_PASS,
    sequence: M431_SEQUENCE,
    modelName: M431_MODEL_NAME,
    newFiles: M431_NEW_FILES,
    blendDefinition: "B(s) = (1 - w(s)) L_low(s) + w(s) L_high(s), w = smoothstep across the transition window centred on the first measured yield knee",
    kneeSlopeMagnitudeRatioThreshold: M431_KNEE_SLOPE_MAGNITUDE_RATIO,
    sources: {
      m393Contract: M393_CONTRACT as string,
      m393EstimatorManifestSha256: m393.m393EstimatorManifestSha256,
      substrate: "CPU_LIVE" as const,
      liveImported: true as const,
    },
    classes,
    classCount: classes.length,
    allAsymptotesRecovered: classes.every((c) => c.lowAsymptoteRecoveredBeforeTransition && c.highAsymptoteRecoveredAfterTransition),
    allBlendsWithinAsymptoteEnvelope: classes.every((c) => c.blendWithinAsymptoteEnvelopeEverywhere),
    classesWhereBlendOvershootsLessThanQuadratic: classes.filter((c) => c.blendOvershootsLessThanQuadratic).length,
    evaluationScope: "IN_SAMPLE_DESCRIPTIVE_ONLY" as const,
    wallClockExcludedFromDigest: true as const,
    adversarialProbes: probes,
    adversarialAllRejected: probes.every((p) => p.rejectedFailClosed),
    honesty: M431_HONESTY,
    honestyFooter: M431_HONESTY_FOOTER,
  };
  return { ...body, m431AsymptoticRegimeBlenderManifestSha256: canonicalSha256(body) };
}

export interface M431ManifestVerification {
  readonly verified: boolean;
  readonly rejectionCodes: readonly string[];
}

export function verifyM431Manifest(candidate: unknown): M431ManifestVerification {
  if (candidate === null || typeof candidate !== "object" || Array.isArray(candidate)) return { verified: false, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] };
  const c = candidate as Record<string, unknown>;
  const codes: string[] = [];
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(c)) if (k !== "m431AsymptoticRegimeBlenderManifestSha256") body[k] = c[k];
  if (c.m431AsymptoticRegimeBlenderManifestSha256 !== canonicalSha256(body)) codes.push("REJECTED_DIGEST_MISMATCH");
  if (c.contract !== M431_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  const h = c.honesty as Record<string, unknown> | undefined;
  if (
    !h ||
    h.canOverrideCpuGate !== false ||
    h.virtualMaterialModel !== true ||
    h.physicalSiliconRequired !== false ||
    h.virtualSiliconMode !== "SIMULATION_ONLY" ||
    h.evidenceOnly !== true ||
    h.noExternalCeilingAssumed !== true ||
    h.fabricatedPhysicalHardwareClaims !== false
  ) {
    codes.push("REJECTED_HONESTY_INVARIANT_VIOLATION");
  }
  const cls = Array.isArray(c.classes) ? (c.classes as Array<Record<string, unknown>>) : [];
  if (cls.length !== 4 || cls.some((x) => x.substrate !== "CPU_LIVE" || x.noExternalCeilingAssumed !== true)) codes.push("REJECTED_CLASS_INVARIANT_VIOLATION");
  if (c.allBlendsWithinAsymptoteEnvelope !== true || c.adversarialAllRejected !== true) codes.push("REJECTED_GATE_NOT_PASSED");
  return { verified: codes.length === 0, rejectionCodes: codes };
}
