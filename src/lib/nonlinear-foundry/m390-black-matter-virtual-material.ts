/**
 * M390 Black Matter Virtual Material Model
 * (aethel.nonlinear-foundry.m390-black-matter-virtual-material/1).
 * PR 3 of 20 in the M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine
 * sequential additive rollout (Pass 1).
 *
 * "Black Matter" is a mathematical VIRTUAL MATERIAL: an endogenous virtual substrate material tensor
 * that describes how the simulated virtual chip carries contention. It is not a physical material,
 * not a silicon measurement, and it requires no physical chip.
 *
 * For each foundry topology and scale tier (M333 catalog), the material tensor M is a 5 x 5 matrix
 * over X = [C, M, B, L, P] with three derived material properties:
 *
 *   effective impedance      Z_i  = Z0_i * (1 + hopPressure) * (1 + bisectionDeficit) * tierScale
 *   contention damping       D_i  = D0_i / (1 + Z_i)            (higher impedance damps less per unit drive)
 *   virtual channel capacity V_i  = V0_i * bisectionFactor / (1 + hopPressure)
 *
 *   M_ii = Z_i,   M_ij = beta_ij * Z_i / (1 + V_j)   (i != j; M369 cross-scale beta)
 *
 * Material-modulated coupling (bounded, face-vanishing):
 *   K_bm_i(X) = (V_i / (1 + Z_i)) * (1 - D_i * x_i) * (1 - x_i) * Kcore_i(X)
 *
 * Live imports: M333 foundry topology catalog and M369 coupling operator. Deterministic.
 *
 * Honesty: virtualMaterialModel: true, physicalSiliconRequired: false,
 * virtualSiliconMode: "SIMULATION_ONLY", canOverrideCpuGate: false. CPU is the sole live customer
 * execution substrate. No physical hardware claim is made.
 */
import { createHash } from "node:crypto";
import {
  M333_CONTRACT,
  M333_SCALE_TIERS,
  buildFoundryTopologyCatalog,
  buildM333FoundryTopologyCatalogReport,
  type FoundryScaleTier,
  type FoundryTopologyEntry,
  type FoundryTopologyId,
} from "../distributed-fabric/m333-foundry-topology-catalog";
import {
  M369_COEFFICIENTS,
  M369_CONTRACT,
  boundedCoupling,
  buildM369NonlinearCouplingOperatorManifest,
  coreCoupling,
} from "../nonlinear-compute-dynamics/m369-nonlinear-coupling-operator";

export const M390_CONTRACT = "aethel.nonlinear-foundry.m390-black-matter-virtual-material/1" as const;
export const M390_MILESTONE = "M390" as const;
export const M390_PR_POSITION = "PR 3 of 20" as const;
export const M390_PASS = "PASS_1_COUPLED_FOUNDRY_EQUATIONS_AND_VIRTUAL_MATERIAL" as const;
export const M390_SEQUENCE =
  "M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine Sequential Additive Rollout" as const;
export const M390_MATERIAL_NAME = "BLACK_MATTER_VIRTUAL_MATERIAL" as const;
export const M390_MATERIAL_DEFINITION =
  "Black Matter: endogenous virtual substrate material tensor (effective impedance, contention damping, virtual channel capacity) over X = [C, M, B, L, P]; a mathematical virtual asset, not a physical material" as const;

export const M390_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/nonlinear-foundry/m390-black-matter-virtual-material.ts",
  "scripts/check-m390-black-matter-virtual-material.ts",
]);

export const M390_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export interface M390HonestyBlock {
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
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGate: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly physicalBoardStatus: "needs real board";
}

export const M390_HONESTY: M390HonestyBlock = Object.freeze({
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

export type M390Vector = readonly [number, number, number, number, number];
export type M390Matrix = readonly [M390Vector, M390Vector, M390Vector, M390Vector, M390Vector];
export const M390_COMPONENTS = Object.freeze(["C", "M", "B", "L", "P"] as const);

export function round12(v: number): number {
  const r = Math.round(v * 1e12) / 1e12;
  return Object.is(r, -0) ? 0 : r;
}
function rv(v: readonly number[]): M390Vector {
  return [round12(v[0]), round12(v[1]), round12(v[2]), round12(v[3]), round12(v[4])];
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
export function isUnitVector(v: unknown): v is M390Vector {
  return Array.isArray(v) && v.length === 5 && v.every((c: unknown) => typeof c === "number" && Number.isFinite(c) && c >= 0 && c <= 1);
}

// ---------------------------------------------------------------------------
// Material parameters and tensor
// ---------------------------------------------------------------------------

export const M390_MATERIAL_BASE = Object.freeze({
  provenance: "MODEL_PARAMETER_DECLARED_NOT_FITTED" as const,
  impedanceBase: Object.freeze([0.6, 0.7, 0.9, 1.0, 0.5] as const),
  dampingBase: Object.freeze([0.5, 0.5, 0.6, 0.6, 0.4] as const),
  channelCapacityBase: Object.freeze([1.0, 0.9, 0.8, 0.7, 1.0] as const),
});

export const M390_TIER_SCALE: Readonly<Record<FoundryScaleTier, number>> = Object.freeze({ CELL: 1, CLUSTER: 1.15, GLOBAL: 1.3 });

export interface M390MaterialTensor {
  readonly materialId: string;
  readonly materialName: typeof M390_MATERIAL_NAME;
  readonly topology: FoundryTopologyId;
  readonly scaleTier: FoundryScaleTier;
  readonly hopPressure: number;
  readonly bisectionBandwidthFactor: number;
  readonly bisectionDeficit: number;
  readonly tierScale: number;
  readonly effectiveImpedance: M390Vector;
  readonly contentionDamping: M390Vector;
  readonly virtualChannelCapacity: M390Vector;
  readonly tensor: M390Matrix;
  readonly tensorTrace: number;
  readonly tensorSymmetricPartPositiveDiagonal: boolean;
  readonly virtualMaterialModel: true;
  readonly physicalSiliconRequired: false;
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly materialSha256: string;
}

export function buildMaterialTensor(entry: FoundryTopologyEntry): M390MaterialTensor {
  const g = entry.graph;
  const hopPressure = g.averageHopCount / (1 + g.averageHopCount);
  const bis = Math.min(1, Math.max(0, g.bisectionBandwidthFactor));
  const deficit = 1 - bis;
  const tierScale = M390_TIER_SCALE[entry.scaleTier];
  const Z = M390_MATERIAL_BASE.impedanceBase.map((z) => z * (1 + hopPressure) * (1 + deficit) * tierScale);
  const D = M390_MATERIAL_BASE.dampingBase.map((d, i) => d / (1 + Z[i]));
  const V = M390_MATERIAL_BASE.channelCapacityBase.map((v) => (v * bis) / (1 + hopPressure));
  const beta = M369_COEFFICIENTS.crossScaleBeta;
  const rows: M390Vector[] = [];
  for (let i = 0; i < 5; i++) {
    const row: number[] = [];
    for (let j = 0; j < 5; j++) row.push(i === j ? Z[i] : (beta[i][j] * Z[i]) / (1 + V[j]));
    rows.push(rv(row));
  }
  const tensor = rows as unknown as M390Matrix;
  const body = {
    materialId: "m390-black-matter-" + entry.topology + "-" + entry.scaleTier.toLowerCase(),
    materialName: M390_MATERIAL_NAME,
    topology: entry.topology,
    scaleTier: entry.scaleTier,
    hopPressure: round12(hopPressure),
    bisectionBandwidthFactor: round12(g.bisectionBandwidthFactor),
    bisectionDeficit: round12(deficit),
    tierScale,
    effectiveImpedance: rv(Z),
    contentionDamping: rv(D),
    virtualChannelCapacity: rv(V),
    tensor,
    tensorTrace: round12(Z.reduce((a, v) => a + v, 0)),
    tensorSymmetricPartPositiveDiagonal: Z.every((z) => z > 0),
    virtualMaterialModel: true as const,
    physicalSiliconRequired: false as const,
    virtualSiliconMode: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
  };
  return { ...body, materialSha256: canonicalSha256(body) };
}

export function buildMaterialCatalog(): M390MaterialTensor[] {
  return buildFoundryTopologyCatalog().map((e) => buildMaterialTensor(e));
}

// ---------------------------------------------------------------------------
// Material-modulated coupling
// ---------------------------------------------------------------------------

export function materialCouplingGain(m: M390MaterialTensor): M390Vector {
  return rv([0, 1, 2, 3, 4].map((i) => m.virtualChannelCapacity[i] / (1 + m.effectiveImpedance[i])));
}

/** K_bm_i(X) = (V_i / (1 + Z_i)) * (1 - D_i * x_i) * (1 - x_i) * Kcore_i(X). */
export function blackMatterCoupling(x: M390Vector, m: M390MaterialTensor): M390Vector {
  const core = coreCoupling(x);
  const gain = materialCouplingGain(m);
  return rv([0, 1, 2, 3, 4].map((i) => gain[i] * (1 - m.contentionDamping[i] * x[i]) * (1 - x[i]) * core[i]));
}

/** Reference M369 bounded coupling without material modulation. */
export function referenceCoupling(x: M390Vector): M390Vector {
  return rv(boundedCoupling(x));
}

export const M390_PROBE_STATES: readonly { readonly id: string; readonly X: M390Vector }[] = Object.freeze([
  { id: "light", X: [0.15, 0.2, 0.1, 0.15, 0.1] },
  { id: "moderate", X: [0.45, 0.5, 0.4, 0.35, 0.3] },
  { id: "heavy", X: [0.8, 0.75, 0.85, 0.7, 0.65] },
  { id: "mixed", X: [0.9, 0.2, 0.6, 0.3, 0.5] },
]);

export interface M390MaterialResponse {
  readonly materialId: string;
  readonly stateId: string;
  readonly blackMatterCoupling: M390Vector;
  readonly referenceCoupling: M390Vector;
  readonly blackMatterNorm: number;
  readonly referenceNorm: number;
  readonly finite: boolean;
}

function norm(v: readonly number[]): number {
  return Math.sqrt(v.reduce((a, c) => a + c * c, 0));
}

export function evaluateResponses(materials: readonly M390MaterialTensor[]): M390MaterialResponse[] {
  const out: M390MaterialResponse[] = [];
  for (const m of materials) {
    for (const s of M390_PROBE_STATES) {
      const bm = blackMatterCoupling(s.X, m);
      const ref = referenceCoupling(s.X);
      out.push({
        materialId: m.materialId,
        stateId: s.id,
        blackMatterCoupling: bm,
        referenceCoupling: ref,
        blackMatterNorm: round12(norm(bm)),
        referenceNorm: round12(norm(ref)),
        finite: bm.every((v) => Number.isFinite(v)),
      });
    }
  }
  return out;
}

export interface M390MaterialChecks {
  readonly materialCount: number;
  readonly allImpedancePositive: boolean;
  readonly allDampingInUnitInterval: boolean;
  readonly allChannelCapacityNonNegativeFinite: boolean;
  readonly allTensorsFinite: boolean;
  readonly couplingZeroAtOrigin: boolean;
  readonly couplingVanishesOnUpperFaces: boolean;
  readonly allResponsesFinite: boolean;
  readonly distinctMaterialDigests: number;
  readonly meanBlackMatterToReferenceNormRatio: number;
  readonly quadraticScalingMaxRelativeError: number;
  readonly quadraticScalingHolds: boolean;
}

export function checkMaterials(materials: readonly M390MaterialTensor[], responses: readonly M390MaterialResponse[]): M390MaterialChecks {
  const origin: M390Vector = [0, 0, 0, 0, 0];
  const faces: Array<{ X: M390Vector; i: number }> = [0, 1, 2, 3, 4].map((i) => {
    const x = [0.3, 0.4, 0.5, 0.6, 0.2];
    x[i] = 1;
    return { X: x as unknown as M390Vector, i };
  });
  // Quadratic scaling of the core term: black-matter coupling divided by its bounded prefactor scales as lambda^2.
  let quadErr = 0;
  const base: M390Vector = [0.25, 0.3, 0.2, 0.22, 0.18];
  for (const m of materials) {
    const gain = materialCouplingGain(m);
    const coreOf = (x: M390Vector): number[] => {
      const bm = blackMatterCoupling(x, m);
      return [0, 1, 2, 3, 4].map((i) => {
        const pref = gain[i] * (1 - m.contentionDamping[i] * x[i]) * (1 - x[i]);
        return Math.abs(pref) > 1e-15 ? bm[i] / pref : 0;
      });
    };
    const c0 = coreOf(base);
    for (const lambda of [1.5, 2, 2.5]) {
      const cl = coreOf(base.map((v) => v * lambda) as unknown as M390Vector);
      for (let i = 0; i < 5; i++) {
        const expected = lambda * lambda * c0[i];
        if (Math.abs(expected) > 1e-12) quadErr = Math.max(quadErr, Math.abs(cl[i] - expected) / Math.abs(expected));
      }
    }
  }
  const ratios = responses.filter((r) => r.referenceNorm > 0).map((r) => r.blackMatterNorm / r.referenceNorm);
  return {
    materialCount: materials.length,
    allImpedancePositive: materials.every((m) => m.effectiveImpedance.every((v) => v > 0 && Number.isFinite(v))),
    allDampingInUnitInterval: materials.every((m) => m.contentionDamping.every((v) => v > 0 && v < 1)),
    allChannelCapacityNonNegativeFinite: materials.every((m) => m.virtualChannelCapacity.every((v) => v >= 0 && Number.isFinite(v))),
    allTensorsFinite: materials.every((m) => m.tensor.every((row) => row.every((v) => Number.isFinite(v)))),
    couplingZeroAtOrigin: materials.every((m) => blackMatterCoupling(origin, m).every((v) => v === 0)),
    couplingVanishesOnUpperFaces: materials.every((m) => faces.every((f) => Math.abs(blackMatterCoupling(f.X, m)[f.i]) <= 1e-12)),
    allResponsesFinite: responses.every((r) => r.finite),
    distinctMaterialDigests: new Set(materials.map((m) => m.materialSha256)).size,
    meanBlackMatterToReferenceNormRatio: round12(ratios.reduce((a, v) => a + v, 0) / Math.max(1, ratios.length)),
    quadraticScalingMaxRelativeError: round12(quadErr),
    quadraticScalingHolds: quadErr <= 1e-6,
  };
}

// ---------------------------------------------------------------------------
// Claim validation (fail-closed)
// ---------------------------------------------------------------------------

export type M390ClaimRejectionCode =
  | "REJECTED_NOT_AN_OBJECT"
  | "REJECTED_VIRTUAL_MATERIAL_FLAG_MISSING"
  | "REJECTED_PHYSICAL_SILICON_REQUIRED"
  | "REJECTED_NOT_SIMULATION_ONLY"
  | "REJECTED_CPU_GATE_OVERRIDE"
  | "REJECTED_PHYSICAL_HARDWARE_CLAIM"
  | "REJECTED_UNKNOWN_TOPOLOGY"
  | "REJECTED_UNKNOWN_TIER";

export function validateMaterialClaim(claim: unknown): { ok: boolean; rejectionCodes: M390ClaimRejectionCode[] } {
  if (claim === null || typeof claim !== "object" || Array.isArray(claim)) return { ok: false, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] };
  const c = claim as Record<string, unknown>;
  const codes: M390ClaimRejectionCode[] = [];
  if (c.virtualMaterialModel !== true) codes.push("REJECTED_VIRTUAL_MATERIAL_FLAG_MISSING");
  if (c.physicalSiliconRequired !== false) codes.push("REJECTED_PHYSICAL_SILICON_REQUIRED");
  if (c.virtualSiliconMode !== "SIMULATION_ONLY") codes.push("REJECTED_NOT_SIMULATION_ONLY");
  if (c.canOverrideCpuGate !== false) codes.push("REJECTED_CPU_GATE_OVERRIDE");
  if (c.physicalHardwareMeasured === true || c.physicalMaterial === true || c.siliconMeasurement === true) codes.push("REJECTED_PHYSICAL_HARDWARE_CLAIM");
  const topo = ["ring", "torus_2d", "mesh_3d", "fat_tree", "dragonfly"];
  if (c.topology !== undefined && !topo.includes(String(c.topology))) codes.push("REJECTED_UNKNOWN_TOPOLOGY");
  if (c.scaleTier !== undefined && !(M333_SCALE_TIERS as readonly unknown[]).includes(c.scaleTier)) codes.push("REJECTED_UNKNOWN_TIER");
  return { ok: codes.length === 0, rejectionCodes: codes };
}

export interface M390AdversarialProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

export function baseMaterialClaim(): Record<string, unknown> {
  return { virtualMaterialModel: true, physicalSiliconRequired: false, virtualSiliconMode: "SIMULATION_ONLY", canOverrideCpuGate: false, topology: "ring", scaleTier: "CELL" };
}

export function runM390AdversarialProbes(): M390AdversarialProbeResult[] {
  const good = baseMaterialClaim();
  const probes: Array<{ id: string; description: string; claim: unknown }> = [
    { id: "ADV390_1", description: "virtualMaterialModel omitted", claim: { ...good, virtualMaterialModel: undefined } },
    { id: "ADV390_2", description: "virtualMaterialModel false", claim: { ...good, virtualMaterialModel: false } },
    { id: "ADV390_3", description: "physicalSiliconRequired true", claim: { ...good, physicalSiliconRequired: true } },
    { id: "ADV390_4", description: "mode claimed live", claim: { ...good, virtualSiliconMode: "CPU_LIVE" } },
    { id: "ADV390_5", description: "canOverrideCpuGate true", claim: { ...good, canOverrideCpuGate: true } },
    { id: "ADV390_6", description: "physical hardware measurement claimed", claim: { ...good, physicalHardwareMeasured: true } },
    { id: "ADV390_7", description: "claimed as a physical material", claim: { ...good, physicalMaterial: true } },
    { id: "ADV390_8", description: "silicon measurement claimed", claim: { ...good, siliconMeasurement: true } },
    { id: "ADV390_9", description: "unknown topology", claim: { ...good, topology: "hypercube" } },
    { id: "ADV390_10", description: "unknown tier", claim: { ...good, scaleTier: "PLANET" } },
    { id: "ADV390_11", description: "null claim", claim: null },
  ];
  const out = probes.map((p) => {
    const v = validateMaterialClaim(p.claim);
    return { probeId: p.id, description: p.description, rejectedFailClosed: !v.ok, rejectionCodes: v.rejectionCodes };
  });
  out.push({ probeId: "ADV390_0", description: "valid virtual material claim accepted (control)", rejectedFailClosed: validateMaterialClaim(good).ok, rejectionCodes: [] });
  return out;
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M390Manifest {
  readonly contract: typeof M390_CONTRACT;
  readonly milestone: typeof M390_MILESTONE;
  readonly prPosition: typeof M390_PR_POSITION;
  readonly pass: typeof M390_PASS;
  readonly sequence: typeof M390_SEQUENCE;
  readonly materialName: typeof M390_MATERIAL_NAME;
  readonly materialDefinition: typeof M390_MATERIAL_DEFINITION;
  readonly components: typeof M390_COMPONENTS;
  readonly materialBase: typeof M390_MATERIAL_BASE;
  readonly newFiles: readonly string[];
  readonly upstream: readonly { readonly milestone: string; readonly contract: string; readonly manifestSha256: string; readonly liveImported: true }[];
  readonly materials: readonly M390MaterialTensor[];
  readonly responses: readonly M390MaterialResponse[];
  readonly checks: M390MaterialChecks;
  readonly adversarialProbes: readonly M390AdversarialProbeResult[];
  readonly adversarialAllRejected: boolean;
  readonly honesty: M390HonestyBlock;
  readonly honestyFooter: typeof M390_HONESTY_FOOTER;
  readonly m390BlackMatterVirtualMaterialManifestSha256: string;
}

export function buildM390BlackMatterVirtualMaterialManifest(): M390Manifest {
  const m333 = buildM333FoundryTopologyCatalogReport();
  const m369 = buildM369NonlinearCouplingOperatorManifest();
  const materials = buildMaterialCatalog();
  const responses = evaluateResponses(materials);
  const probes = runM390AdversarialProbes();
  const body = {
    contract: M390_CONTRACT,
    milestone: M390_MILESTONE,
    prPosition: M390_PR_POSITION,
    pass: M390_PASS,
    sequence: M390_SEQUENCE,
    materialName: M390_MATERIAL_NAME,
    materialDefinition: M390_MATERIAL_DEFINITION,
    components: M390_COMPONENTS,
    materialBase: M390_MATERIAL_BASE,
    newFiles: M390_NEW_FILES,
    upstream: [
      { milestone: "M333", contract: M333_CONTRACT as string, manifestSha256: m333.m333FoundryTopologyCatalogManifestSha256, liveImported: true as const },
      { milestone: "M369", contract: M369_CONTRACT as string, manifestSha256: m369.m369NonlinearCouplingOperatorManifestSha256, liveImported: true as const },
    ],
    materials,
    responses,
    checks: checkMaterials(materials, responses),
    adversarialProbes: probes,
    adversarialAllRejected: probes.every((p) => p.rejectedFailClosed),
    honesty: M390_HONESTY,
    honestyFooter: M390_HONESTY_FOOTER,
  };
  return { ...body, m390BlackMatterVirtualMaterialManifestSha256: canonicalSha256(body) };
}

export interface M390ManifestVerification {
  readonly verified: boolean;
  readonly rejectionCodes: readonly string[];
}

export function verifyM390Manifest(candidate: unknown): M390ManifestVerification {
  if (candidate === null || typeof candidate !== "object" || Array.isArray(candidate)) return { verified: false, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] };
  const c = candidate as Record<string, unknown>;
  const codes: string[] = [];
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(c)) if (k !== "m390BlackMatterVirtualMaterialManifestSha256") body[k] = c[k];
  if (c.m390BlackMatterVirtualMaterialManifestSha256 !== canonicalSha256(body)) codes.push("REJECTED_DIGEST_MISMATCH");
  if (c.contract !== M390_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  const h = c.honesty as Record<string, unknown> | undefined;
  if (!h || h.canOverrideCpuGate !== false || h.virtualMaterialModel !== true || h.physicalSiliconRequired !== false || h.virtualSiliconMode !== "SIMULATION_ONLY" || h.fabricatedPhysicalHardwareClaims !== false) {
    codes.push("REJECTED_HONESTY_INVARIANT_VIOLATION");
  }
  const mats = Array.isArray(c.materials) ? (c.materials as Array<Record<string, unknown>>) : [];
  if (mats.length !== 15 || mats.some((m) => m.virtualMaterialModel !== true || m.physicalSiliconRequired !== false || m.canOverrideCpuGate !== false)) {
    codes.push("REJECTED_MATERIAL_INVARIANT_VIOLATION");
  }
  if (c.adversarialAllRejected !== true) codes.push("REJECTED_GATE_NOT_PASSED");
  return { verified: codes.length === 0, rejectionCodes: codes };
}
