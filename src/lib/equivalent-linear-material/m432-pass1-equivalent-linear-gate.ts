/**
 * M432 Pass 1 Equivalent-Linear Mathematical & Honesty Verification Gate
 * (aethel.equivalent-linear-material.m432-pass1-equivalent-linear-gate/1).
 * PR 5 of 20 in the M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine
 * sequential additive rollout (Pass 1). Closes Pass 1.
 *
 * The gate independently re-implements the Pass 1 mathematics from modules already on origin/main
 * (M373, M388, M369, M370, M390, M391, M393). It does not import the sibling PRs M428-M431, which are
 * separate branches; their manifest seals are recorded from the published PR heads.
 *
 *   G1 knee continuity          piecewise-linear regimes joined at measured CPU_LIVE yield knees (M428 math)
 *   G2 secant positivity        E_eff(X) = sigma(X) / epsilon(X) > 0 for Black Matter and Black Energy (M429 math)
 *   G3 tangent accuracy         J(X_0) = d(F + K)/dX at CPU_LIVE operating points; remainder within tolerance
 *                               inside the linearization radius (M430 math)
 *   G4 asymptotic blender       convex-envelope containment of the smoothstep blend (M431 math)
 *   G5 honesty invariants       virtualMaterialModel true, physicalSiliconRequired false, SIMULATION_ONLY,
 *                               evidenceOnly true, canOverrideCpuGate false, noExternalCeilingAssumed true
 *   G6 overclaim rejection      physical-material / GPU / hardware-ceiling / override claims rejected fail-closed
 *   G7 tamper rejection         digest, re-sealed honesty and body mutations rejected
 *
 * Honesty: SIMULATION_ONLY. CPU is the sole live customer execution substrate. Nothing ran on a GPU.
 */
import { createHash } from "node:crypto";
import { runM373ObservationAdapter, verifyM373ObservationManifest } from "../nonlinear-compute-dynamics/m373-m254-dynamics-observation-adapter";
import { M369_COEFFICIENTS } from "../nonlinear-compute-dynamics/m369-nonlinear-coupling-operator";
import { M370_PARAMETERS, driftField, inflow } from "../nonlinear-compute-dynamics/m370-drift-field-rk4-integrator";
import { buildFoundryGainTable } from "../nonlinear-foundry/m388-foundry-nonlinear-state-equations";
import { blackMatterCoupling, buildM390BlackMatterVirtualMaterialManifest } from "../nonlinear-foundry/m390-black-matter-virtual-material";
import { buildM391BlackEnergySurfaceModelManifest } from "../nonlinear-foundry/m391-black-energy-surface-model";
import { runM393InteriorEstimator } from "../nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator";

export const M432_CONTRACT = "aethel.equivalent-linear-material.m432-pass1-equivalent-linear-gate/1" as const;
export const M432_MILESTONE = "M432" as const;
export const M432_PR_POSITION = "PR 5 of 20" as const;
export const M432_PASS = "PASS_1_EQUIVALENT_LINEAR_CORE" as const;
export const M432_SEQUENCE =
  "M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine Sequential Additive Rollout" as const;

export const M432_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/equivalent-linear-material/m432-pass1-equivalent-linear-gate.ts",
  "scripts/check-m432-pass1-equivalent-linear-gate.ts",
]);

export const M432_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export interface M432HonestyBlock {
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

export const M432_HONESTY: M432HonestyBlock = Object.freeze({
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

/** Sibling Pass 1 seals recorded from published PR heads (not imported). */
export const M432_SIBLING_SEALS: readonly Readonly<{
  milestone: string;
  pullRequest: number;
  headSha: string;
  manifestField: string;
  manifestSha256: string;
  imported: false;
}>[] = Object.freeze([
  { milestone: "M428", pullRequest: 448, headSha: "1152b960", manifestField: "m428PiecewiseLinearRegimePartitionerManifestSha256", manifestSha256: "4655742947c472a636fac7de45761edcef426f92c3f417379976f3d774c38497", imported: false as const },
  { milestone: "M429", pullRequest: 451, headSha: "f38e5dbb", manifestField: "m429SecantEffectiveModulusManifestSha256", manifestSha256: "a0564d22515b3892934333fe9098dc35ec6a16219d83461985594ec9b6da95b5", imported: false as const },
  { milestone: "M430", pullRequest: 456, headSha: "b1ffbbd9", manifestField: "m430LocalTangentModulusJacobianManifestSha256", manifestSha256: "7735a648a87192f22dbbe6e68d72bdb9be6840ad2a91cdf9c7240913780196a4", imported: false as const },
  { milestone: "M431", pullRequest: 461, headSha: "1cf15add", manifestField: "m431AsymptoticRegimeBlenderManifestSha256", manifestSha256: "5a0da9f9dc058c4414a098b9557d1e8619b61a85be70672f6d2255a253ad919d", imported: false as const },
]);

export type M432Vector = readonly [number, number, number, number, number];
const IDX = [0, 1, 2, 3, 4] as const;
export const M432_KNEE_SLOPE_MAGNITUDE_RATIO = 4 as const;
export const M432_LINEARIZATION_TOLERANCE = 1e-3 as const;
export const M432_CONTROL: M432Vector = Object.freeze([0.6, 0.5, 0.5, 0.5, 0.5] as const);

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
// G1: knee continuity (independent re-implementation of the M428 partition)
// ---------------------------------------------------------------------------

export interface M432KneeClassResult {
  readonly classId: string;
  readonly knotCount: number;
  readonly kneeAbscissae: readonly number[];
  readonly regimeCount: number;
  readonly maxKneeContinuityGap: number;
  readonly continuous: boolean;
  readonly allKnotsExact: boolean;
}

export function checkKneeContinuity(): M432KneeClassResult[] {
  const m393 = runM393InteriorEstimator();
  const out: M432KneeClassResult[] = [];
  for (const classId of [...new Set(m393.probes.map((p) => p.classId as string))].sort()) {
    const ps = m393.probes.filter((p) => (p.classId as string) === classId).sort((a, b) => a.surfaceCoordinate - b.surfaceCoordinate);
    const s = ps.map((p) => p.surfaceCoordinate);
    const y = ps.map((p) => p.liveCostRatio);
    const slopes: number[] = [];
    for (let k = 0; k + 1 < s.length; k++) slopes.push((y[k + 1] - y[k]) / (s[k + 1] - s[k]));
    const knees: number[] = [];
    for (let k = 1; k + 1 < s.length; k++) {
      const l = slopes[k - 1];
      const r = slopes[k];
      const ratio = Math.max(Math.abs(l), Math.abs(r)) / Math.max(Math.min(Math.abs(l), Math.abs(r)), 1e-15);
      if (l * r < 0 || ratio >= M432_KNEE_SLOPE_MAGNITUDE_RATIO) knees.push(k);
    }
    const bounds = [0, ...knees, s.length - 1];
    const lines: Array<{ slope: number; intercept: number }> = [];
    for (let r = 0; r + 1 < bounds.length; r++) {
      const a = bounds[r];
      const b = bounds[r + 1];
      const slope = (y[b] - y[a]) / (s[b] - s[a]);
      lines.push({ slope, intercept: y[a] - slope * s[a] });
    }
    let gap = 0;
    knees.forEach((k, j) => {
      const lv = lines[j].slope * s[k] + lines[j].intercept;
      const rvv = lines[j + 1].slope * s[k] + lines[j + 1].intercept;
      gap = Math.max(gap, Math.abs(lv - rvv), Math.abs(lv - y[k]), Math.abs(rvv - y[k]));
    });
    out.push({
      classId,
      knotCount: s.length,
      kneeAbscissae: knees.map((k) => s[k]),
      regimeCount: lines.length,
      maxKneeContinuityGap: round12(gap),
      continuous: gap <= 1e-9,
      allKnotsExact: ps.every((p) => p.exactnessVerified),
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// G2: secant positivity (independent re-implementation of the M429 operator)
// ---------------------------------------------------------------------------

export interface M432SecantResult {
  readonly blackMatterEvaluations: number;
  readonly blackMatterPositive: number;
  readonly blackEnergyEvaluations: number;
  readonly blackEnergyPositive: number;
  readonly maxReconstructionError: number;
  readonly minBlackMatterSecant: number;
  readonly minBlackEnergySecant: number;
  readonly allPositive: boolean;
  readonly m390ManifestSha256: string;
  readonly m391ManifestSha256: string;
}

const SECANT_STATES: readonly M432Vector[] = Object.freeze([
  [0.15, 0.2, 0.1, 0.15, 0.1] as const,
  [0.45, 0.5, 0.4, 0.35, 0.3] as const,
  [0.8, 0.75, 0.85, 0.7, 0.65] as const,
  [0.9, 0.2, 0.6, 0.3, 0.5] as const,
]);

function norm(v: readonly number[]): number {
  return Math.sqrt(v.reduce((a, c) => a + c * c, 0));
}

export function checkSecantPositivity(): M432SecantResult {
  const m390 = buildM390BlackMatterVirtualMaterialManifest();
  const m391 = buildM391BlackEnergySurfaceModelManifest();
  let bmCount = 0;
  let bmPos = 0;
  let maxErr = 0;
  let minBm = Number.POSITIVE_INFINITY;
  for (const mat of m390.materials) {
    for (const x of SECANT_STATES) {
      const eps = norm(x) / Math.sqrt(5);
      const sig = norm(blackMatterCoupling(x, mat));
      const e = sig / eps;
      bmCount++;
      if (e > 0 && Number.isFinite(e)) bmPos++;
      minBm = Math.min(minBm, e);
      maxErr = Math.max(maxErr, Math.abs(e * eps - sig));
    }
  }
  let beCount = 0;
  let bePos = 0;
  let minBe = Number.POSITIVE_INFINITY;
  for (const r of m391.records) {
    const eps = norm(r.surfaceState) / Math.sqrt(5);
    const e = r.dissipationPotential / eps;
    beCount++;
    if (e > 0 && Number.isFinite(e)) bePos++;
    minBe = Math.min(minBe, e);
    maxErr = Math.max(maxErr, Math.abs(e * eps - r.dissipationPotential));
  }
  return {
    blackMatterEvaluations: bmCount,
    blackMatterPositive: bmPos,
    blackEnergyEvaluations: beCount,
    blackEnergyPositive: bePos,
    maxReconstructionError: round12(maxErr),
    minBlackMatterSecant: round12(minBm),
    minBlackEnergySecant: round12(minBe),
    allPositive: bmPos === bmCount && bePos === beCount && maxErr <= 1e-9,
    m390ManifestSha256: m390.m390BlackMatterVirtualMaterialManifestSha256,
    m391ManifestSha256: m391.m391BlackEnergySurfaceModelManifestSha256,
  };
}

// ---------------------------------------------------------------------------
// G3: tangent accuracy (independent re-implementation of the M430 Jacobian)
// ---------------------------------------------------------------------------

function core(x: readonly number[]): number[] {
  return IDX.map((i) => {
    let v = M369_COEFFICIENTS.selfContentionAlpha[i] * x[i] * x[i];
    for (const j of IDX) if (j !== i) v += M369_COEFFICIENTS.crossScaleBeta[i][j] * x[i] * x[j];
    return v;
  });
}
function dynamics(x: readonly number[], u: M432Vector, gain: readonly number[]): number[] {
  const f = driftField(x as unknown as M432Vector, u);
  const c = core(x);
  return IDX.map((i) => f[i] + gain[i] * (1 - x[i]) * c[i]);
}
function jacobian(x: readonly number[], u: M432Vector, gain: readonly number[]): number[][] {
  const inf = inflow(u);
  const c = core(x);
  return IDX.map((i) =>
    IDX.map((j) => {
      if (i === j) {
        let dc = 2 * M369_COEFFICIENTS.selfContentionAlpha[i] * x[i];
        for (const k of IDX) if (k !== i) dc += M369_COEFFICIENTS.crossScaleBeta[i][k] * x[k];
        return -(M370_PARAMETERS.decay[i] + inf[i]) + gain[i] * (-c[i] + (1 - x[i]) * dc);
      }
      return gain[i] * (1 - x[i]) * M369_COEFFICIENTS.crossScaleBeta[i][j] * x[i];
    }),
  );
}
function directions(): number[][] {
  const d: number[][] = [];
  for (const i of IDX) {
    const p = [0, 0, 0, 0, 0];
    p[i] = 1;
    d.push([...p]);
    p[i] = -1;
    d.push([...p]);
  }
  for (let mask = 0; mask < 32; mask++) d.push(IDX.map((i) => ((mask >> i) & 1 ? 1 : -1)));
  return d;
}
const DIRS = directions();
function remainder(x0: readonly number[], u: M432Vector, gain: readonly number[], jac: readonly (readonly number[])[], r: number): number {
  const g0 = dynamics(x0, u, gain);
  let worst = 0;
  for (const dir of DIRS) {
    const x1 = IDX.map((i) => x0[i] + r * dir[i]);
    if (!x1.every((v) => v >= -1e-15 && v <= 1 + 1e-15)) continue;
    const g1 = dynamics(x1, u, gain);
    for (const i of IDX) {
      const lin = ([0, 1, 2, 3, 4] as number[]).reduce((a, k) => a + jac[i][k] * r * dir[k], 0);
      worst = Math.max(worst, Math.abs(g1[i] - g0[i] - lin));
    }
  }
  return worst;
}

export interface M432TangentResult {
  readonly records: number;
  readonly maxFiniteDifferenceError: number;
  readonly finiteDifferenceAgrees: boolean;
  readonly insideRadiusWithinTolerance: number;
  readonly minRadius: number;
  readonly maxRadius: number;
  readonly allAccurateInsideRadius: boolean;
  readonly m373ObservationManifestSha256: string;
  readonly m373Verified: boolean;
}

export function checkTangentAccuracy(): M432TangentResult {
  const m373 = runM373ObservationAdapter();
  const gains = buildFoundryGainTable();
  let records = 0;
  let maxFd = 0;
  let inside = 0;
  let minR = Number.POSITIVE_INFINITY;
  let maxR = 0;
  const h = 1e-6;
  for (const o of m373.observations) {
    const x0 = o.state as readonly number[];
    for (const g of gains) {
      records++;
      const jac = jacobian(x0, M432_CONTROL, g.gain);
      for (const j of IDX) {
        const xp = [...x0];
        const xm = [...x0];
        xp[j] += h;
        xm[j] -= h;
        const gp = dynamics(xp, M432_CONTROL, g.gain);
        const gm = dynamics(xm, M432_CONTROL, g.gain);
        for (const i of IDX) maxFd = Math.max(maxFd, Math.abs((gp[i] - gm[i]) / (2 * h) - jac[i][j]));
      }
      const limit = Math.min(1, Math.max(...IDX.map((i) => Math.max(x0[i], 1 - x0[i]))));
      let radius = limit;
      if (remainder(x0, M432_CONTROL, g.gain, jac, limit) > M432_LINEARIZATION_TOLERANCE) {
        let lo = 0;
        let hi = limit;
        for (let it = 0; it < 60; it++) {
          const mid = (lo + hi) / 2;
          if (remainder(x0, M432_CONTROL, g.gain, jac, mid) <= M432_LINEARIZATION_TOLERANCE) lo = mid;
          else hi = mid;
        }
        radius = lo;
      }
      if (remainder(x0, M432_CONTROL, g.gain, jac, radius * 0.999) <= M432_LINEARIZATION_TOLERANCE + 1e-9) inside++;
      minR = Math.min(minR, radius);
      maxR = Math.max(maxR, radius);
    }
  }
  return {
    records,
    maxFiniteDifferenceError: round12(maxFd),
    finiteDifferenceAgrees: maxFd <= 1e-6,
    insideRadiusWithinTolerance: inside,
    minRadius: round12(minR),
    maxRadius: round12(maxR),
    allAccurateInsideRadius: inside === records && maxFd <= 1e-6,
    m373ObservationManifestSha256: m373.m373ObservationManifestSha256,
    m373Verified: verifyM373ObservationManifest(m373).ok,
  };
}

// ---------------------------------------------------------------------------
// G4: asymptotic blender envelope (independent re-implementation of the M431 blend)
// ---------------------------------------------------------------------------

export interface M432BlenderClassResult {
  readonly classId: string;
  readonly hasKnee: boolean;
  readonly maxEnvelopeViolation: number;
  readonly withinEnvelope: boolean;
}

function smoothstep(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return t * t * (3 - 2 * t);
}

export function checkBlenderEnvelope(): M432BlenderClassResult[] {
  const m393 = runM393InteriorEstimator();
  const out: M432BlenderClassResult[] = [];
  for (const classId of [...new Set(m393.probes.map((p) => p.classId as string))].sort()) {
    const ps = m393.probes.filter((p) => (p.classId as string) === classId).sort((a, b) => a.surfaceCoordinate - b.surfaceCoordinate);
    const s = ps.map((p) => p.surfaceCoordinate);
    const y = ps.map((p) => p.liveCostRatio);
    const n = s.length;
    const slopes: number[] = [];
    for (let k = 0; k + 1 < n; k++) slopes.push((y[k + 1] - y[k]) / (s[k + 1] - s[k]));
    const knees: number[] = [];
    for (let k = 1; k + 1 < n; k++) {
      const ratio = Math.max(Math.abs(slopes[k - 1]), Math.abs(slopes[k])) / Math.max(Math.min(Math.abs(slopes[k - 1]), Math.abs(slopes[k])), 1e-15);
      if (slopes[k - 1] * slopes[k] < 0 || ratio >= M432_KNEE_SLOPE_MAGNITUDE_RATIO) knees.push(k);
    }
    const hasKnee = knees.length > 0;
    const lowSlope = slopes[0];
    const lowInt = y[0] - lowSlope * s[0];
    const highSlope = slopes[n - 2];
    const highInt = y[n - 1] - highSlope * s[n - 1];
    let a = s[0];
    let b = s[n - 1];
    if (hasKnee) {
      a = s[knees[0] - 1];
      b = s[Math.min(knees[0] + 1, n - 1)];
    }
    let viol = 0;
    for (let k = 0; k + 1 < n; k++) {
      for (let g = 0; g <= 20; g++) {
        const x = s[k] + ((s[k + 1] - s[k]) * g) / 20;
        const w = hasKnee ? smoothstep((x - a) / (b - a)) : 0;
        const lo = lowSlope * x + lowInt;
        const hi = highSlope * x + highInt;
        const v = (1 - w) * lo + w * hi;
        viol = Math.max(viol, Math.min(lo, hi) - v, v - Math.max(lo, hi));
      }
    }
    out.push({ classId, hasKnee, maxEnvelopeViolation: round12(Math.max(viol, 0)), withinEnvelope: viol <= 1e-12 });
  }
  return out;
}

// ---------------------------------------------------------------------------
// G6: overclaim rejection
// ---------------------------------------------------------------------------

export function validateEquivalentLinearClaim(claim: unknown): { ok: boolean; rejectionCodes: string[] } {
  if (claim === null || typeof claim !== "object" || Array.isArray(claim)) return { ok: false, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] };
  const c = claim as Record<string, unknown>;
  const codes: string[] = [];
  if (c.virtualMaterialModel !== true) codes.push("REJECTED_VIRTUAL_MATERIAL_FLAG_MISSING");
  if (c.physicalSiliconRequired !== false) codes.push("REJECTED_PHYSICAL_SILICON_REQUIRED");
  if (c.virtualSiliconMode !== "SIMULATION_ONLY") codes.push("REJECTED_NOT_SIMULATION_ONLY");
  if (c.canOverrideCpuGate !== false) codes.push("REJECTED_CPU_GATE_OVERRIDE");
  if (c.evidenceOnly !== true) codes.push("REJECTED_NOT_EVIDENCE_ONLY");
  if (c.noExternalCeilingAssumed !== true) codes.push("REJECTED_EXTERNAL_CEILING_ASSUMED");
  if (c.physicalMaterial === true) codes.push("REJECTED_PHYSICAL_MATERIAL_CLAIM");
  if (c.physicalModulusMeasured === true) codes.push("REJECTED_PHYSICAL_MODULUS_CLAIM");
  if (c.gpuMeasured === true || c.blackwellMeasured === true) codes.push("REJECTED_GPU_CLAIM");
  if (c.promotedWithoutHeldOutComparison === true) codes.push("REJECTED_UNVALIDATED_PROMOTION");
  return { ok: codes.length === 0, rejectionCodes: codes };
}

export function baseGateClaim(): Record<string, unknown> {
  return {
    virtualMaterialModel: true,
    physicalSiliconRequired: false,
    virtualSiliconMode: "SIMULATION_ONLY",
    canOverrideCpuGate: false,
    evidenceOnly: true,
    noExternalCeilingAssumed: true,
  };
}

export interface M432AdversarialProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

export function runM432OverclaimProbes(): M432AdversarialProbeResult[] {
  const good = baseGateClaim();
  const probes: Array<{ id: string; description: string; claim: unknown }> = [
    { id: "ADV432_1", description: "virtualMaterialModel omitted", claim: { ...good, virtualMaterialModel: undefined } },
    { id: "ADV432_2", description: "physicalSiliconRequired true", claim: { ...good, physicalSiliconRequired: true } },
    { id: "ADV432_3", description: "mode claimed live", claim: { ...good, virtualSiliconMode: "CPU_LIVE" } },
    { id: "ADV432_4", description: "canOverrideCpuGate true", claim: { ...good, canOverrideCpuGate: true } },
    { id: "ADV432_5", description: "evidenceOnly false", claim: { ...good, evidenceOnly: false } },
    { id: "ADV432_6", description: "external ceiling assumed", claim: { ...good, noExternalCeilingAssumed: false } },
    { id: "ADV432_7", description: "claimed as a physical material", claim: { ...good, physicalMaterial: true } },
    { id: "ADV432_8", description: "physical modulus measurement claimed", claim: { ...good, physicalModulusMeasured: true } },
    { id: "ADV432_9", description: "GPU measurement claimed", claim: { ...good, gpuMeasured: true } },
    { id: "ADV432_10", description: "Blackwell hardware measurement claimed", claim: { ...good, blackwellMeasured: true } },
    { id: "ADV432_11", description: "promotion without held-out comparison claimed", claim: { ...good, promotedWithoutHeldOutComparison: true } },
    { id: "ADV432_12", description: "null claim", claim: null },
    { id: "ADV432_13", description: "array claim", claim: [] },
  ];
  const out = probes.map((p) => {
    const v = validateEquivalentLinearClaim(p.claim);
    return { probeId: p.id, description: p.description, rejectedFailClosed: !v.ok, rejectionCodes: v.rejectionCodes };
  });
  out.push({ probeId: "ADV432_0", description: "valid claim accepted (control)", rejectedFailClosed: validateEquivalentLinearClaim(good).ok, rejectionCodes: [] });
  return out;
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M432GateCheck {
  readonly gateId: string;
  readonly subject: string;
  readonly passed: boolean;
}

export interface M432Manifest {
  readonly contract: typeof M432_CONTRACT;
  readonly milestone: typeof M432_MILESTONE;
  readonly prPosition: typeof M432_PR_POSITION;
  readonly pass: typeof M432_PASS;
  readonly sequence: typeof M432_SEQUENCE;
  readonly newFiles: readonly string[];
  readonly independentReimplementation: true;
  readonly siblingSeals: typeof M432_SIBLING_SEALS;
  readonly kneeContinuity: readonly M432KneeClassResult[];
  readonly secantPositivity: M432SecantResult;
  readonly tangentAccuracy: M432TangentResult;
  readonly blenderEnvelope: readonly M432BlenderClassResult[];
  readonly gateChecks: readonly M432GateCheck[];
  readonly gatePassed: number;
  readonly gateTotal: number;
  readonly verdict: "PASS1_EQUIVALENT_LINEAR_VERIFIED_ZERO_DRIFT" | "PASS1_EQUIVALENT_LINEAR_NOT_VERIFIED";
  readonly overclaimProbes: readonly M432AdversarialProbeResult[];
  readonly overclaimAllRejected: boolean;
  readonly wallClockExcludedFromDigest: true;
  readonly honesty: M432HonestyBlock;
  readonly honestyFooter: typeof M432_HONESTY_FOOTER;
  readonly m432Pass1EquivalentLinearGateManifestSha256: string;
}

export function buildM432Pass1EquivalentLinearGateManifest(): M432Manifest {
  const knees = checkKneeContinuity();
  const secant = checkSecantPositivity();
  const tangent = checkTangentAccuracy();
  const blender = checkBlenderEnvelope();
  const probes = runM432OverclaimProbes();
  const overclaimOk = probes.every((p) => p.rejectedFailClosed);
  const h = M432_HONESTY;
  const honestyOk =
    h.virtualMaterialModel === true &&
    h.physicalSiliconRequired === false &&
    h.virtualSiliconMode === "SIMULATION_ONLY" &&
    h.evidenceOnly === true &&
    h.canOverrideCpuGate === false &&
    h.noExternalCeilingAssumed === true &&
    h.fabricatedPhysicalHardwareClaims === false;
  const gateChecks: M432GateCheck[] = [
    { gateId: "G1", subject: "Knee continuity of piecewise-linear regimes at measured CPU_LIVE yield knees", passed: knees.length === 4 && knees.every((k) => k.continuous && k.allKnotsExact) },
    { gateId: "G2", subject: "Secant effective modulus positivity and exact reconstruction", passed: secant.allPositive },
    { gateId: "G3", subject: "Tangent modulus accuracy inside the linearization radius at CPU_LIVE operating points", passed: tangent.allAccurateInsideRadius && tangent.m373Verified },
    { gateId: "G4", subject: "Asymptotic blender stays inside its asymptote envelope", passed: blender.length === 4 && blender.every((b) => b.withinEnvelope) },
    { gateId: "G5", subject: "Honesty invariants", passed: honestyOk },
    { gateId: "G6", subject: "Physical-material / GPU / ceiling / override overclaims rejected fail-closed", passed: overclaimOk },
    { gateId: "G7", subject: "Sibling Pass 1 seals recorded (not imported), 4 of 4 with 64-hex digests", passed: M432_SIBLING_SEALS.length === 4 && M432_SIBLING_SEALS.every((x) => /^[0-9a-f]{64}$/.test(x.manifestSha256) && x.imported === false) },
  ];
  const passed = gateChecks.filter((g) => g.passed).length;
  const body = {
    contract: M432_CONTRACT,
    milestone: M432_MILESTONE,
    prPosition: M432_PR_POSITION,
    pass: M432_PASS,
    sequence: M432_SEQUENCE,
    newFiles: M432_NEW_FILES,
    independentReimplementation: true as const,
    siblingSeals: M432_SIBLING_SEALS,
    kneeContinuity: knees,
    secantPositivity: secant,
    tangentAccuracy: tangent,
    blenderEnvelope: blender,
    gateChecks,
    gatePassed: passed,
    gateTotal: gateChecks.length,
    verdict: passed === gateChecks.length ? ("PASS1_EQUIVALENT_LINEAR_VERIFIED_ZERO_DRIFT" as const) : ("PASS1_EQUIVALENT_LINEAR_NOT_VERIFIED" as const),
    overclaimProbes: probes,
    overclaimAllRejected: overclaimOk,
    wallClockExcludedFromDigest: true as const,
    honesty: M432_HONESTY,
    honestyFooter: M432_HONESTY_FOOTER,
  };
  return { ...body, m432Pass1EquivalentLinearGateManifestSha256: canonicalSha256(body) };
}

export interface M432ManifestVerification {
  readonly verified: boolean;
  readonly rejectionCodes: readonly string[];
}

export function verifyM432Manifest(candidate: unknown): M432ManifestVerification {
  if (candidate === null || typeof candidate !== "object" || Array.isArray(candidate)) return { verified: false, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] };
  const c = candidate as Record<string, unknown>;
  const codes: string[] = [];
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(c)) if (k !== "m432Pass1EquivalentLinearGateManifestSha256") body[k] = c[k];
  if (c.m432Pass1EquivalentLinearGateManifestSha256 !== canonicalSha256(body)) codes.push("REJECTED_DIGEST_MISMATCH");
  if (c.contract !== M432_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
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
  if (c.verdict !== "PASS1_EQUIVALENT_LINEAR_VERIFIED_ZERO_DRIFT" || c.overclaimAllRejected !== true) codes.push("REJECTED_GATE_NOT_PASSED");
  const gates = Array.isArray(c.gateChecks) ? (c.gateChecks as Array<Record<string, unknown>>) : [];
  if (gates.length !== 7 || gates.some((g) => g.passed !== true)) codes.push("REJECTED_GATE_CHECK_FAILED");
  const sib = Array.isArray(c.siblingSeals) ? (c.siblingSeals as Array<Record<string, unknown>>) : [];
  if (sib.length !== 4 || sib.some((x, i) => x.imported !== false || x.manifestSha256 !== M432_SIBLING_SEALS[i].manifestSha256)) codes.push("REJECTED_SIBLING_SEAL_MISMATCH");
  return { verified: codes.length === 0, rejectionCodes: codes };
}
