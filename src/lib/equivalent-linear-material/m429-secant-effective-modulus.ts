/**
 * M429 Secant / Effective Modulus Operator E_eff(X) = sigma(X) / epsilon(X)
 * (aethel.equivalent-linear-material.m429-secant-effective-modulus/1).
 * PR 2 of 20 in the M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine
 * sequential additive rollout (Pass 1).
 *
 * In equivalent-linear material modelling the secant (effective) modulus E_eff = sigma / epsilon lets a
 * nonlinear stress-strain curve be used as if it were the linear relation sigma = E_eff * epsilon at the
 * operating state. Here the same construction is applied to the VIRTUAL material models:
 *
 * Black Matter (M390), per material tensor and operating state X in [0, 1]^5:
 *   strain  epsilon(X) = ||X||_2 / sqrt(5)                  (normalized operating magnitude, in [0, 1])
 *   stress  sigma(X)   = ||K_bm(X)||_2                      (Black Matter material-modulated coupling magnitude)
 *   E_eff(X)           = sigma(X) / epsilon(X)              (epsilon > 0)
 *   per component      E_eff_i(X) = K_bm_i(X) / x_i         (x_i > 0)
 *
 * Black Energy (M391), per CPU_LIVE surface record:
 *   strain  epsilon = ||X||_2 / sqrt(5) of the measured surface state
 *   stress  sigma   = dissipation potential D
 *   E_eff             = D / epsilon
 *
 * Equivalent-linear reconstruction: sigma_eq(X) = E_eff(X) * epsilon(X) reproduces sigma(X) exactly at the
 * operating state, and the scalar map t -> E_eff(X) * t is non-decreasing for t >= 0 whenever E_eff(X) >= 0.
 *
 * Live imports: M390 Black Matter virtual material and M391 Black Energy surface model (CPU_LIVE surface).
 *
 * Honesty: SIMULATION_ONLY virtual-material mathematics; not a physical modulus and not a hardware
 * measurement. virtualMaterialModel: true, physicalSiliconRequired: false, canOverrideCpuGate: false.
 */
import { createHash } from "node:crypto";
import {
  M390_CONTRACT,
  blackMatterCoupling,
  buildM390BlackMatterVirtualMaterialManifest,
  type M390MaterialTensor,
} from "../nonlinear-foundry/m390-black-matter-virtual-material";
import {
  M391_CONTRACT,
  buildM391BlackEnergySurfaceModelManifest,
} from "../nonlinear-foundry/m391-black-energy-surface-model";

export const M429_CONTRACT = "aethel.equivalent-linear-material.m429-secant-effective-modulus/1" as const;
export const M429_MILESTONE = "M429" as const;
export const M429_PR_POSITION = "PR 2 of 20" as const;
export const M429_PASS = "PASS_1_EQUIVALENT_LINEAR_CORE" as const;
export const M429_SEQUENCE =
  "M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine Sequential Additive Rollout" as const;
export const M429_OPERATOR = "E_eff(X) = sigma(X) / epsilon(X)" as const;

export const M429_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/equivalent-linear-material/m429-secant-effective-modulus.ts",
  "scripts/check-m429-secant-effective-modulus.ts",
]);

export const M429_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export interface M429HonestyBlock {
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

export const M429_HONESTY: M429HonestyBlock = Object.freeze({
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

export type M429Vector = readonly [number, number, number, number, number];
export const M429_COMPONENTS = Object.freeze(["C", "M", "B", "L", "P"] as const);
export const M429_RECONSTRUCTION_TOLERANCE = 1e-9 as const;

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
export function isUnitVector(v: unknown): v is M429Vector {
  return Array.isArray(v) && v.length === 5 && v.every((c: unknown) => typeof c === "number" && Number.isFinite(c) && c >= 0 && c <= 1);
}
function norm(v: readonly number[]): number {
  return Math.sqrt(v.reduce((a, c) => a + c * c, 0));
}

/** Normalized operating magnitude epsilon(X) = ||X||_2 / sqrt(5). */
export function strainOf(x: M429Vector): number {
  return norm(x) / Math.sqrt(5);
}

// ---------------------------------------------------------------------------
// Black Matter secant modulus
// ---------------------------------------------------------------------------

export interface M429BlackMatterSecant {
  readonly materialId: string;
  readonly topology: string;
  readonly scaleTier: string;
  readonly stateId: string;
  readonly state: M429Vector;
  readonly strain: number;
  readonly stress: number;
  readonly effectiveModulus: number;
  readonly componentCoupling: M429Vector;
  readonly componentEffectiveModulus: readonly (number | null)[];
  readonly reconstructedStress: number;
  readonly reconstructionError: number;
  readonly positive: boolean;
  readonly equivalentLinearMapMonotone: boolean;
  readonly recordSha256: string;
}

export function blackMatterSecant(m: M390MaterialTensor, stateId: string, x: M429Vector): M429BlackMatterSecant {
  if (!isUnitVector(x)) throw new Error("M429: state must be in [0, 1]^5");
  const k = blackMatterCoupling(x, m);
  const strain = strainOf(x);
  const stress = norm(k);
  if (!(strain > 0)) throw new Error("M429: secant modulus undefined at the origin");
  const e = stress / strain;
  const comp = [0, 1, 2, 3, 4].map((i) => (x[i] > 0 ? k[i] / x[i] : null));
  const reconstructed = e * strain;
  const body = {
    materialId: m.materialId,
    topology: m.topology as string,
    scaleTier: m.scaleTier as string,
    stateId,
    state: x,
    strain: round12(strain),
    stress: round12(stress),
    effectiveModulus: round12(e),
    componentCoupling: [round12(k[0]), round12(k[1]), round12(k[2]), round12(k[3]), round12(k[4])] as const,
    componentEffectiveModulus: comp.map((v) => (v === null ? null : round12(v))),
    reconstructedStress: round12(reconstructed),
    reconstructionError: round12(Math.abs(reconstructed - stress)),
    positive: e > 0 && Number.isFinite(e),
    equivalentLinearMapMonotone: e >= 0,
    virtualMaterialModel: true as const,
    physicalSiliconRequired: false as const,
    canOverrideCpuGate: false as const,
  };
  return { ...body, recordSha256: canonicalSha256(body) };
}

/** Equivalent-linear scalar response t -> E_eff * t. */
export function equivalentLinearResponse(effectiveModulus: number, t: number): number {
  return effectiveModulus * t;
}

// ---------------------------------------------------------------------------
// Radial monotonicity of the Black Matter stress along a loading ray
// ---------------------------------------------------------------------------

export interface M429RadialProfile {
  readonly materialId: string;
  readonly direction: M429Vector;
  readonly samples: readonly Readonly<{ lambda: number; strain: number; stress: number; effectiveModulus: number }>[];
  readonly stressNonDecreasingAlongRay: boolean;
  readonly effectiveModulusNonDecreasingAlongRay: boolean;
}

export const M429_RAY_DIRECTION: M429Vector = Object.freeze([0.9, 0.8, 0.85, 0.75, 0.7] as const);
export const M429_RAY_LAMBDAS: readonly number[] = Object.freeze([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0]);

export function radialProfile(m: M390MaterialTensor): M429RadialProfile {
  const samples = M429_RAY_LAMBDAS.map((lambda) => {
    const x = M429_RAY_DIRECTION.map((v) => v * lambda) as unknown as M429Vector;
    const s = blackMatterSecant(m, "ray-" + lambda, x);
    return { lambda, strain: s.strain, stress: s.stress, effectiveModulus: s.effectiveModulus };
  });
  let stressMono = true;
  let modMono = true;
  for (let i = 1; i < samples.length; i++) {
    if (samples[i].stress < samples[i - 1].stress - 1e-12) stressMono = false;
    if (samples[i].effectiveModulus < samples[i - 1].effectiveModulus - 1e-12) modMono = false;
  }
  return {
    materialId: m.materialId,
    direction: M429_RAY_DIRECTION,
    samples,
    stressNonDecreasingAlongRay: stressMono,
    effectiveModulusNonDecreasingAlongRay: modMono,
  };
}

// ---------------------------------------------------------------------------
// Black Energy secant modulus
// ---------------------------------------------------------------------------

export interface M429BlackEnergySecant {
  readonly recordId: string;
  readonly classId: string;
  readonly schedule: string;
  readonly substrate: "CPU_LIVE";
  readonly surfaceState: M429Vector;
  readonly strain: number;
  readonly dissipationPotential: number;
  readonly endogenousBlackEnergy: number;
  readonly effectiveModulus: number;
  readonly reconstructedDissipation: number;
  readonly reconstructionError: number;
  readonly positive: boolean;
  readonly sourceRecordSha256: string;
  readonly recordSha256: string;
}

// ---------------------------------------------------------------------------
// Claim validation
// ---------------------------------------------------------------------------

export function validateSecantClaim(claim: unknown): { ok: boolean; rejectionCodes: string[] } {
  if (claim === null || typeof claim !== "object" || Array.isArray(claim)) return { ok: false, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] };
  const c = claim as Record<string, unknown>;
  const codes: string[] = [];
  if (c.virtualMaterialModel !== true) codes.push("REJECTED_VIRTUAL_MATERIAL_FLAG_MISSING");
  if (c.physicalSiliconRequired !== false) codes.push("REJECTED_PHYSICAL_SILICON_REQUIRED");
  if (c.virtualSiliconMode !== "SIMULATION_ONLY") codes.push("REJECTED_NOT_SIMULATION_ONLY");
  if (c.canOverrideCpuGate !== false) codes.push("REJECTED_CPU_GATE_OVERRIDE");
  if (c.evidenceOnly !== true) codes.push("REJECTED_NOT_EVIDENCE_ONLY");
  if (c.physicalModulusMeasured === true || c.physicalMaterial === true || c.gpuMeasured === true) codes.push("REJECTED_PHYSICAL_HARDWARE_CLAIM");
  if (c.state !== undefined && !isUnitVector(c.state)) codes.push("REJECTED_STATE_OUT_OF_DOMAIN");
  if (c.strain !== undefined && !(typeof c.strain === "number" && c.strain > 0)) codes.push("REJECTED_NON_POSITIVE_STRAIN");
  return { ok: codes.length === 0, rejectionCodes: codes };
}

export function baseSecantClaim(): Record<string, unknown> {
  return {
    virtualMaterialModel: true,
    physicalSiliconRequired: false,
    virtualSiliconMode: "SIMULATION_ONLY",
    canOverrideCpuGate: false,
    evidenceOnly: true,
    state: [0.45, 0.5, 0.4, 0.35, 0.3],
    strain: 0.4,
  };
}

export interface M429AdversarialProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

export function runM429AdversarialProbes(): M429AdversarialProbeResult[] {
  const good = baseSecantClaim();
  const probes: Array<{ id: string; description: string; claim: unknown }> = [
    { id: "ADV429_1", description: "virtualMaterialModel omitted", claim: { ...good, virtualMaterialModel: undefined } },
    { id: "ADV429_2", description: "physicalSiliconRequired true", claim: { ...good, physicalSiliconRequired: true } },
    { id: "ADV429_3", description: "mode claimed live", claim: { ...good, virtualSiliconMode: "CPU_LIVE" } },
    { id: "ADV429_4", description: "canOverrideCpuGate true", claim: { ...good, canOverrideCpuGate: true } },
    { id: "ADV429_5", description: "evidenceOnly false", claim: { ...good, evidenceOnly: false } },
    { id: "ADV429_6", description: "physical modulus measurement claimed", claim: { ...good, physicalModulusMeasured: true } },
    { id: "ADV429_7", description: "claimed as a physical material", claim: { ...good, physicalMaterial: true } },
    { id: "ADV429_8", description: "GPU measurement claimed", claim: { ...good, gpuMeasured: true } },
    { id: "ADV429_9", description: "state outside [0, 1]^5", claim: { ...good, state: [1.2, 0.5, 0.4, 0.3, 0.2] } },
    { id: "ADV429_10", description: "zero strain (secant undefined)", claim: { ...good, strain: 0 } },
    { id: "ADV429_11", description: "null claim", claim: null },
  ];
  const out = probes.map((p) => {
    const v = validateSecantClaim(p.claim);
    return { probeId: p.id, description: p.description, rejectedFailClosed: !v.ok, rejectionCodes: v.rejectionCodes };
  });
  out.push({ probeId: "ADV429_0", description: "valid claim accepted (control)", rejectedFailClosed: validateSecantClaim(good).ok, rejectionCodes: [] });
  return out;
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export const M429_OPERATING_STATES: readonly { readonly id: string; readonly X: M429Vector }[] = Object.freeze([
  { id: "light", X: [0.15, 0.2, 0.1, 0.15, 0.1] as const },
  { id: "moderate", X: [0.45, 0.5, 0.4, 0.35, 0.3] as const },
  { id: "heavy", X: [0.8, 0.75, 0.85, 0.7, 0.65] as const },
  { id: "mixed", X: [0.9, 0.2, 0.6, 0.3, 0.5] as const },
]);

export interface M429Manifest {
  readonly contract: typeof M429_CONTRACT;
  readonly milestone: typeof M429_MILESTONE;
  readonly prPosition: typeof M429_PR_POSITION;
  readonly pass: typeof M429_PASS;
  readonly sequence: typeof M429_SEQUENCE;
  readonly operator: typeof M429_OPERATOR;
  readonly components: typeof M429_COMPONENTS;
  readonly newFiles: readonly string[];
  readonly definitions: Readonly<{
    strain: "epsilon(X) = ||X||_2 / sqrt(5)";
    blackMatterStress: "sigma(X) = ||K_bm(X)||_2 (M390 material-modulated coupling)";
    blackEnergyStress: "sigma = dissipation potential D (M391, derived from CPU_LIVE surface)";
  }>;
  readonly sources: Readonly<{
    m390Contract: string;
    m390ManifestSha256: string;
    m391Contract: string;
    m391ManifestSha256: string;
    m391SourceSubstrate: "CPU_LIVE";
    liveImported: true;
  }>;
  readonly blackMatterSecants: readonly M429BlackMatterSecant[];
  readonly blackMatterSecantCount: number;
  readonly allBlackMatterSecantsPositive: boolean;
  readonly allBlackMatterComponentSecantsNonNegative: boolean;
  readonly allEquivalentLinearMapsMonotone: boolean;
  readonly maxBlackMatterReconstructionError: number;
  readonly radialProfiles: readonly M429RadialProfile[];
  readonly radialStressNonDecreasingCount: number;
  readonly radialEffectiveModulusNonDecreasingCount: number;
  readonly blackEnergySecants: readonly M429BlackEnergySecant[];
  readonly allBlackEnergySecantsPositive: boolean;
  readonly maxBlackEnergyReconstructionError: number;
  readonly wallClockExcludedFromDigest: true;
  readonly adversarialProbes: readonly M429AdversarialProbeResult[];
  readonly adversarialAllRejected: boolean;
  readonly honesty: M429HonestyBlock;
  readonly honestyFooter: typeof M429_HONESTY_FOOTER;
  readonly m429SecantEffectiveModulusManifestSha256: string;
}

export function buildM429SecantEffectiveModulusManifest(): M429Manifest {
  const m390 = buildM390BlackMatterVirtualMaterialManifest();
  const m391 = buildM391BlackEnergySurfaceModelManifest();
  const secants: M429BlackMatterSecant[] = [];
  for (const mat of m390.materials) for (const s of M429_OPERATING_STATES) secants.push(blackMatterSecant(mat, s.id, s.X));
  const profiles = m390.materials.map((mat) => radialProfile(mat));
  const be: M429BlackEnergySecant[] = m391.records.map((r) => {
    const x = r.surfaceState as M429Vector;
    const strain = strainOf(x);
    const e = r.dissipationPotential / strain;
    const rec = e * strain;
    const body = {
      recordId: "m429-" + r.recordId,
      classId: r.classId,
      schedule: r.schedule,
      substrate: "CPU_LIVE" as const,
      surfaceState: x,
      strain: round12(strain),
      dissipationPotential: r.dissipationPotential,
      endogenousBlackEnergy: r.endogenousBlackEnergy,
      effectiveModulus: round12(e),
      reconstructedDissipation: round12(rec),
      reconstructionError: round12(Math.abs(rec - r.dissipationPotential)),
      positive: e > 0 && Number.isFinite(e),
      sourceRecordSha256: r.recordSha256,
    };
    return { ...body, recordSha256: canonicalSha256(body) };
  });
  const probes = runM429AdversarialProbes();
  const body = {
    contract: M429_CONTRACT,
    milestone: M429_MILESTONE,
    prPosition: M429_PR_POSITION,
    pass: M429_PASS,
    sequence: M429_SEQUENCE,
    operator: M429_OPERATOR,
    components: M429_COMPONENTS,
    newFiles: M429_NEW_FILES,
    definitions: {
      strain: "epsilon(X) = ||X||_2 / sqrt(5)" as const,
      blackMatterStress: "sigma(X) = ||K_bm(X)||_2 (M390 material-modulated coupling)" as const,
      blackEnergyStress: "sigma = dissipation potential D (M391, derived from CPU_LIVE surface)" as const,
    },
    sources: {
      m390Contract: M390_CONTRACT as string,
      m390ManifestSha256: m390.m390BlackMatterVirtualMaterialManifestSha256,
      m391Contract: M391_CONTRACT as string,
      m391ManifestSha256: m391.m391BlackEnergySurfaceModelManifestSha256,
      m391SourceSubstrate: "CPU_LIVE" as const,
      liveImported: true as const,
    },
    blackMatterSecants: secants,
    blackMatterSecantCount: secants.length,
    allBlackMatterSecantsPositive: secants.every((s) => s.positive),
    allBlackMatterComponentSecantsNonNegative: secants.every((s) => s.componentEffectiveModulus.every((v) => v === null || v >= 0)),
    allEquivalentLinearMapsMonotone: secants.every((s) => s.equivalentLinearMapMonotone),
    maxBlackMatterReconstructionError: round12(Math.max(...secants.map((s) => s.reconstructionError))),
    radialProfiles: profiles,
    radialStressNonDecreasingCount: profiles.filter((p) => p.stressNonDecreasingAlongRay).length,
    radialEffectiveModulusNonDecreasingCount: profiles.filter((p) => p.effectiveModulusNonDecreasingAlongRay).length,
    blackEnergySecants: be,
    allBlackEnergySecantsPositive: be.every((s) => s.positive),
    maxBlackEnergyReconstructionError: round12(Math.max(...be.map((s) => s.reconstructionError))),
    wallClockExcludedFromDigest: true as const,
    adversarialProbes: probes,
    adversarialAllRejected: probes.every((p) => p.rejectedFailClosed),
    honesty: M429_HONESTY,
    honestyFooter: M429_HONESTY_FOOTER,
  };
  return { ...body, m429SecantEffectiveModulusManifestSha256: canonicalSha256(body) };
}

export interface M429ManifestVerification {
  readonly verified: boolean;
  readonly rejectionCodes: readonly string[];
}

export function verifyM429Manifest(candidate: unknown): M429ManifestVerification {
  if (candidate === null || typeof candidate !== "object" || Array.isArray(candidate)) return { verified: false, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] };
  const c = candidate as Record<string, unknown>;
  const codes: string[] = [];
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(c)) if (k !== "m429SecantEffectiveModulusManifestSha256" && k !== "excludedWallClockTelemetry") body[k] = c[k];
  if (c.m429SecantEffectiveModulusManifestSha256 !== canonicalSha256(body)) codes.push("REJECTED_DIGEST_MISMATCH");
  if (c.contract !== M429_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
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
  if (c.allBlackMatterSecantsPositive !== true || c.allBlackEnergySecantsPositive !== true || c.allEquivalentLinearMapsMonotone !== true) {
    codes.push("REJECTED_SECANT_POSITIVITY_VIOLATION");
  }
  const bm = Array.isArray(c.blackMatterSecants) ? (c.blackMatterSecants as Array<Record<string, unknown>>) : [];
  if (bm.length !== 60 || bm.some((s) => s.virtualMaterialModel !== true || s.physicalSiliconRequired !== false || s.canOverrideCpuGate !== false)) {
    codes.push("REJECTED_SECANT_RECORD_INVARIANT_VIOLATION");
  }
  if (c.adversarialAllRejected !== true) codes.push("REJECTED_GATE_NOT_PASSED");
  return { verified: codes.length === 0, rejectionCodes: codes };
}
