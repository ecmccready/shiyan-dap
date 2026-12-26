/**
 * M388 Foundry-Coupled Nonlinear State Equations
 * (aethel.nonlinear-foundry.m388-foundry-nonlinear-state-equations/1).
 * PR 1 of 20 in the M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine
 * sequential additive rollout. Opens Pass 1 (Coupled Foundry Equations & Black Matter / Black Energy
 * Virtual Material).
 *
 * Couples the nonlinear state equations for Compute (C), Memory (M), Bandwidth (B), Latency (L)
 * and Power (P),
 *
 *     dX/dt = F(X, U) + K_foundry(X),
 *     F_i(X, U) = -decay_i * x_i + inflow_i(U) * (1 - x_i)                (M370 drift field)
 *     K_foundry_i(X) = g_i(topology, tier) * (1 - x_i) * Kcore_i(X)       (M369 bounded coupling)
 *     Kcore_i(X) = alpha_i * x_i^2 + sum_{j != i} beta_ij * x_i * x_j
 *
 * to the Virtual Silicon Foundry topology catalog (M333: ring, torus_2d, mesh_3d, fat_tree,
 * dragonfly x CELL, CLUSTER, GLOBAL). The foundry gain g_i is derived deterministically from the
 * catalog graph metrics (average hop count, diameter, bisection bandwidth factor) and the catalog
 * cost shares. The gain is non-negative, so the foundry coupling keeps the M369 face-vanishing
 * property and the unit box [0, 1]^5 stays invariant.
 *
 * Live imports: M333 foundry topology catalog, M368 five-scale state space, M369 coupling operator,
 * M370 drift field and RK4 step. Deterministic: no clock, no randomness, no I/O.
 *
 * Honesty: every trajectory here is SIMULATION_ONLY evidence (evidenceOnly: true,
 * canOverrideCpuGate: false). CPU is the sole live customer execution substrate. Nothing here is a
 * physical silicon, GPU, RDMA or NVLink measurement.
 */
import { createHash } from "node:crypto";
import {
  M333_CONTRACT,
  M333_SCALE_TIERS,
  M333_TOPOLOGIES,
  buildFoundryTopologyCatalog,
  buildM333FoundryTopologyCatalogReport,
  type FoundryScaleTier,
  type FoundryTopologyEntry,
  type FoundryTopologyId,
} from "../distributed-fabric/m333-foundry-topology-catalog";
import {
  M368_CONTRACT,
  M368_DYNAMICS_EQUATION,
  M368_STATE_COMPONENT_DEFINITIONS,
  M368_STATE_COMPONENTS,
  buildM368FiveScaleStateSpaceManifest,
} from "../nonlinear-compute-dynamics/m368-five-scale-state-space";
import {
  M369_COEFFICIENTS,
  M369_CONTRACT,
  boundedCoupling,
  buildM369NonlinearCouplingOperatorManifest,
  coreCoupling,
  type M369Vector,
} from "../nonlinear-compute-dynamics/m369-nonlinear-coupling-operator";
import {
  M370_CONTRACT,
  buildM370DriftFieldRk4IntegratorManifest,
  driftField,
  rk4Step,
} from "../nonlinear-compute-dynamics/m370-drift-field-rk4-integrator";

export const M388_CONTRACT = "aethel.nonlinear-foundry.m388-foundry-nonlinear-state-equations/1" as const;
export const M388_MILESTONE = "M388" as const;
export const M388_PR_POSITION = "PR 1 of 20" as const;
export const M388_PASS = "PASS_1_COUPLED_FOUNDRY_EQUATIONS_AND_VIRTUAL_MATERIAL" as const;
export const M388_SEQUENCE =
  "M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine Sequential Additive Rollout" as const;
export const M388_DYNAMICS_EQUATION = "dX/dt = F(X, U) + K_foundry(X)" as const;
export const M388_VALUE_DEFINITION =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;
export const M388_GAIN_PROVENANCE = "DERIVED_FROM_M333_SIMULATION_ONLY_CATALOG_METRICS" as const;

export const M388_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/nonlinear-foundry/m388-foundry-nonlinear-state-equations.ts",
  "scripts/check-m388-foundry-nonlinear-state-equations.ts",
]);

export const M388_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export interface M388HonestyBlock {
  readonly substrateMode: "CPU_LIVE_SOLE_LIVE";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly foundryCouplingStatus: "SIMULATION_ONLY";
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly physicalSiliconRequired: false;
  readonly acquisitionGate: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly blackwellHardwareMeasurementStatus: "NOT_MEASURED_ON_GPU";
  readonly physicalBoardStatus: "needs real board";
  readonly autoMergeAllowed: false;
  readonly autoBillingAllowed: false;
}

export const M388_HONESTY: M388HonestyBlock = Object.freeze({
  substrateMode: "CPU_LIVE_SOLE_LIVE",
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconMode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
  cpuLiveAlwaysGoverns: true,
  foundryCouplingStatus: "SIMULATION_ONLY",
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  physicalSiliconRequired: false,
  acquisitionGate: "LOCKED_0_OF_5",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  blackwellHardwareMeasurementStatus: "NOT_MEASURED_ON_GPU",
  physicalBoardStatus: "needs real board",
  autoMergeAllowed: false,
  autoBillingAllowed: false,
});

// ---------------------------------------------------------------------------
// Deterministic helpers
// ---------------------------------------------------------------------------

export type M388Vector = readonly [number, number, number, number, number];
export const M388_DIMENSION = 5 as const;
export const M388_STATE_COMPONENTS = M368_STATE_COMPONENTS;

export function round12(v: number): number {
  const r = Math.round(v * 1e12) / 1e12;
  return Object.is(r, -0) ? 0 : r;
}

function roundVec(v: readonly number[]): M388Vector {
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

export function isUnitVector(v: unknown): v is M388Vector {
  return (
    Array.isArray(v) &&
    v.length === M388_DIMENSION &&
    v.every((c: unknown) => typeof c === "number" && Number.isFinite(c) && c >= 0 && c <= 1)
  );
}

// ---------------------------------------------------------------------------
// Foundry gain derived from the M333 catalog
// ---------------------------------------------------------------------------

export const M388_TIER_SCALE: Readonly<Record<FoundryScaleTier, number>> = Object.freeze({
  CELL: 1,
  CLUSTER: 1.15,
  GLOBAL: 1.3,
});

export interface M388FoundryGain {
  readonly entryId: string;
  readonly topology: FoundryTopologyId;
  readonly scaleTier: FoundryScaleTier;
  readonly nodeCount: number;
  readonly averageHopCount: number;
  readonly diameterHops: number;
  readonly bisectionBandwidthFactor: number;
  readonly hopPressure: number;
  readonly bisectionDeficit: number;
  readonly tierScale: number;
  readonly networkCostShare: number;
  readonly coordinationCostShare: number;
  /** Per-component non-negative foundry gain g = [gC, gM, gB, gL, gP]. */
  readonly gain: M388Vector;
  readonly gainProvenance: typeof M388_GAIN_PROVENANCE;
  readonly provenance: "SIMULATION_ONLY";
  readonly canOverrideCpuGate: false;
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

/**
 * Foundry gain per component. Network-facing components (B, L) feel hop pressure and bisection
 * deficit most strongly; compute (C) feels it least. All terms are non-negative.
 */
export function deriveFoundryGain(entry: FoundryTopologyEntry): M388FoundryGain {
  const g = entry.graph;
  const hopPressure = g.averageHopCount / (1 + g.averageHopCount);
  const bisectionDeficit = 1 - clamp01(g.bisectionBandwidthFactor);
  const tierScale = M388_TIER_SCALE[entry.scaleTier];
  const net = entry.costShares.network;
  const coord = entry.costShares.coordination;
  const base = hopPressure + bisectionDeficit;
  const gain: M388Vector = [
    1 + tierScale * (0.1 * base + 0.1 * net),
    1 + tierScale * (0.15 * base + 0.1 * net),
    1 + tierScale * (0.35 * base + 0.25 * net),
    1 + tierScale * (0.4 * base + 0.2 * coord + 0.1 * (g.diameterHops / (1 + g.diameterHops))),
    1 + tierScale * (0.2 * base + 0.1 * (net + coord)),
  ];
  return {
    entryId: entry.entryId,
    topology: entry.topology,
    scaleTier: entry.scaleTier,
    nodeCount: g.nodeCount,
    averageHopCount: round12(g.averageHopCount),
    diameterHops: g.diameterHops,
    bisectionBandwidthFactor: round12(g.bisectionBandwidthFactor),
    hopPressure: round12(hopPressure),
    bisectionDeficit: round12(bisectionDeficit),
    tierScale,
    networkCostShare: round12(net),
    coordinationCostShare: round12(coord),
    gain: roundVec(gain),
    gainProvenance: M388_GAIN_PROVENANCE,
    provenance: "SIMULATION_ONLY",
    canOverrideCpuGate: false,
  };
}

export function buildFoundryGainTable(): M388FoundryGain[] {
  return buildFoundryTopologyCatalog().map((e) => deriveFoundryGain(e));
}

// ---------------------------------------------------------------------------
// Foundry-coupled equations
// ---------------------------------------------------------------------------

/** Foundry-modulated bounded coupling K_foundry_i(X) = g_i * (1 - x_i) * Kcore_i(X). */
export function foundryCoupling(x: M388Vector, gain: M388Vector): M388Vector {
  const k = boundedCoupling(x as M369Vector);
  return roundVec([0, 1, 2, 3, 4].map((i) => gain[i] * k[i]));
}

export function foundryDrift(x: M388Vector, u: M388Vector): M388Vector {
  return roundVec(driftField(x, u));
}

export type M388DynamicsMode = "FOUNDRY_NONLINEAR" | "LINEAR_BASELINE_NO_COUPLING";

export function foundryDynamics(x: M388Vector, u: M388Vector, gain: M388Vector, mode: M388DynamicsMode = "FOUNDRY_NONLINEAR"): M388Vector {
  const f = driftField(x, u);
  if (mode === "LINEAR_BASELINE_NO_COUPLING") return roundVec(f);
  const k = foundryCoupling(x, gain);
  return roundVec([0, 1, 2, 3, 4].map((i) => f[i] + k[i]));
}

function addScaled(x: M388Vector, k: readonly number[], h: number): M388Vector {
  return [0, 1, 2, 3, 4].map((i) => x[i] + h * k[i]) as unknown as M388Vector;
}

/** Classical RK4 step of the foundry-coupled system (fixed control over the step). */
export function foundryRk4Step(x: M388Vector, u: M388Vector, gain: M388Vector, h: number, mode: M388DynamicsMode = "FOUNDRY_NONLINEAR"): M388Vector {
  const k1 = foundryDynamics(x, u, gain, mode);
  const k2 = foundryDynamics(addScaled(x, k1, h / 2), u, gain, mode);
  const k3 = foundryDynamics(addScaled(x, k2, h / 2), u, gain, mode);
  const k4 = foundryDynamics(addScaled(x, k3, h), u, gain, mode);
  return [0, 1, 2, 3, 4].map((i) => x[i] + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])) as unknown as M388Vector;
}

export const M388_STEP_SIZE = 0.01;
export const M388_STEPS = 1500;

export interface M388Trajectory {
  readonly trajectoryId: string;
  readonly entryId: string;
  readonly topology: FoundryTopologyId;
  readonly scaleTier: FoundryScaleTier;
  readonly mode: M388DynamicsMode;
  readonly evidenceMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly X0: M388Vector;
  readonly U: M388Vector;
  readonly gain: M388Vector;
  readonly stepSize: number;
  readonly steps: number;
  readonly finalState: M388Vector;
  readonly finalDerivativeNorm: number;
  readonly allSamplesFinite: boolean;
  readonly allSamplesInUnitBox: boolean;
  readonly minComponent: number;
  readonly maxComponent: number;
  readonly clampingApplied: false;
  readonly trajectorySha256: string;
}

export function integrateFoundry(
  trajectoryId: string,
  entry: M388FoundryGain,
  X0: M388Vector,
  U: M388Vector,
  mode: M388DynamicsMode = "FOUNDRY_NONLINEAR",
  stepSize: number = M388_STEP_SIZE,
  steps: number = M388_STEPS,
): M388Trajectory {
  let x: M388Vector = X0;
  let finite = true;
  let inBox = true;
  let minC = Math.min(...x);
  let maxC = Math.max(...x);
  const digestParts: string[] = [];
  for (let s = 1; s <= steps; s++) {
    x = foundryRk4Step(x, U, entry.gain, stepSize, mode);
    for (const c of x) {
      if (!Number.isFinite(c)) finite = false;
      if (!(c >= -1e-12 && c <= 1 + 1e-12)) inBox = false;
      minC = Math.min(minC, c);
      maxC = Math.max(maxC, c);
    }
    if (s % 50 === 0 || s === steps) digestParts.push(roundVec(x).join(","));
  }
  const d = foundryDynamics(x, U, entry.gain, mode);
  const body = {
    trajectoryId,
    entryId: entry.entryId,
    mode,
    X0,
    U,
    gain: entry.gain,
    stepSize,
    steps,
    samples: digestParts,
  };
  return {
    trajectoryId,
    entryId: entry.entryId,
    topology: entry.topology,
    scaleTier: entry.scaleTier,
    mode,
    evidenceMode: "SIMULATION_ONLY",
    evidenceOnly: true,
    canOverrideCpuGate: false,
    X0,
    U,
    gain: entry.gain,
    stepSize,
    steps,
    finalState: roundVec(x),
    finalDerivativeNorm: round12(Math.sqrt(d.reduce((a, v) => a + v * v, 0))),
    allSamplesFinite: finite,
    allSamplesInUnitBox: inBox,
    minComponent: round12(minC),
    maxComponent: round12(maxC),
    clampingApplied: false,
    trajectorySha256: canonicalSha256(body),
  };
}

// ---------------------------------------------------------------------------
// Reference cases and structural checks
// ---------------------------------------------------------------------------

export interface M388ReferenceCase {
  readonly caseId: string;
  readonly X0: M388Vector;
  readonly U: M388Vector;
}

export const M388_REFERENCE_CASES: readonly M388ReferenceCase[] = Object.freeze([
  { caseId: "light-load", X0: [0.1, 0.1, 0.1, 0.1, 0.1], U: [0.3, 0.3, 0.6, 0.4, 0.5] },
  { caseId: "heavy-load", X0: [0.6, 0.55, 0.5, 0.45, 0.4], U: [0.9, 0.8, 0.4, 0.5, 0.2] },
  { caseId: "near-saturation", X0: [0.9, 0.85, 0.9, 0.8, 0.75], U: [0.95, 0.9, 0.3, 0.6, 0.1] },
]);

export interface M388CaseComparison {
  readonly caseId: string;
  readonly entryId: string;
  readonly nonlinearFinal: M388Vector;
  readonly linearFinal: M388Vector;
  readonly foundryVsUnmodulatedFinalDistance: number;
  readonly nonlinearVsLinearFinalDistance: number;
  readonly bounded: boolean;
  readonly deterministic: boolean;
}

function dist(a: readonly number[], b: readonly number[]): number {
  return Math.sqrt(a.reduce((acc, v, i) => acc + (v - b[i]) * (v - b[i]), 0));
}

/** Unmodulated M370 RK4 final state (foundry gain identically 1), for comparison. */
function unmodulatedFinal(X0: M388Vector, U: M388Vector): M388Vector {
  let x: M388Vector = X0;
  for (let s = 0; s < M388_STEPS; s++) x = rk4Step(x, U, M388_STEP_SIZE, "NONLINEAR");
  return roundVec(x);
}

export function runCaseComparisons(gains: readonly M388FoundryGain[]): M388CaseComparison[] {
  const out: M388CaseComparison[] = [];
  for (const c of M388_REFERENCE_CASES) {
    const unmod = unmodulatedFinal(c.X0, c.U);
    for (const g of gains) {
      const nl = integrateFoundry(c.caseId + "@" + g.entryId, g, c.X0, c.U, "FOUNDRY_NONLINEAR");
      const again = integrateFoundry(c.caseId + "@" + g.entryId, g, c.X0, c.U, "FOUNDRY_NONLINEAR");
      const lin = integrateFoundry(c.caseId + "@" + g.entryId, g, c.X0, c.U, "LINEAR_BASELINE_NO_COUPLING");
      out.push({
        caseId: c.caseId,
        entryId: g.entryId,
        nonlinearFinal: nl.finalState,
        linearFinal: lin.finalState,
        foundryVsUnmodulatedFinalDistance: round12(dist(nl.finalState, unmod)),
        nonlinearVsLinearFinalDistance: round12(dist(nl.finalState, lin.finalState)),
        bounded: nl.allSamplesInUnitBox && nl.allSamplesFinite && lin.allSamplesInUnitBox && lin.allSamplesFinite,
        deterministic: nl.trajectorySha256 === again.trajectorySha256,
      });
    }
  }
  return out;
}

export interface M388StructureChecks {
  readonly couplingZeroAtOrigin: boolean;
  readonly couplingVanishesOnUpperFaces: boolean;
  readonly quadraticHomogeneityMaxError: number;
  readonly quadraticHomogeneityHolds: boolean;
  readonly allGainsAtLeastOne: boolean;
  readonly allGainsFinite: boolean;
  readonly distinctGainVectors: number;
  /** Observed only: topologies whose latency gain is non-decreasing CELL -> CLUSTER -> GLOBAL. */
  readonly topologiesWithTierMonotoneLatencyGain: readonly FoundryTopologyId[];
  readonly tierMonotonicityNote: string;
  readonly coefficientsMatchM369: boolean;
}

export function checkStructure(gains: readonly M388FoundryGain[]): M388StructureChecks {
  const origin: M388Vector = [0, 0, 0, 0, 0];
  const zeroAtOrigin = gains.every((g) => foundryCoupling(origin, g.gain).every((v) => v === 0));
  const probes: M388Vector[] = [
    [1, 0.3, 0.4, 0.5, 0.2],
    [0.3, 1, 0.4, 0.5, 0.2],
    [0.3, 0.4, 1, 0.5, 0.2],
    [0.3, 0.4, 0.5, 1, 0.2],
    [0.3, 0.4, 0.5, 0.2, 1],
  ];
  const facesVanish = gains.every((g) => probes.every((p, i) => Math.abs(foundryCoupling(p, g.gain)[i]) <= 1e-12));
  let homErr = 0;
  const base: M388Vector = [0.3, 0.45, 0.5, 0.35, 0.25];
  for (const lambda of [0.5, 1.5, 2, 3]) {
    const scaled = base.map((v) => v * lambda);
    const a = coreCoupling(scaled as unknown as M369Vector);
    const b = coreCoupling(base as M369Vector);
    for (let i = 0; i < 5; i++) homErr = Math.max(homErr, Math.abs(a[i] - lambda * lambda * b[i]));
  }
  const distinct = new Set(gains.map((g) => g.gain.join(","))).size;
  const mono: FoundryTopologyId[] = [];
  for (const t of M333_TOPOLOGIES) {
    const cell = gains.find((g) => g.topology === t && g.scaleTier === "CELL");
    const cluster = gains.find((g) => g.topology === t && g.scaleTier === "CLUSTER");
    const glob = gains.find((g) => g.topology === t && g.scaleTier === "GLOBAL");
    if (cell && cluster && glob && cell.gain[3] <= cluster.gain[3] + 1e-12 && cluster.gain[3] <= glob.gain[3] + 1e-12) mono.push(t);
  }
  const coeffMatch =
    canonicalJson(M369_COEFFICIENTS.selfContentionAlpha) === canonicalJson([0.3, 0.35, 0.4, 0.45, 0.25]);
  return {
    couplingZeroAtOrigin: zeroAtOrigin,
    couplingVanishesOnUpperFaces: facesVanish,
    quadraticHomogeneityMaxError: round12(homErr),
    quadraticHomogeneityHolds: homErr <= 1e-9,
    allGainsAtLeastOne: gains.every((g) => g.gain.every((v) => v >= 1)),
    allGainsFinite: gains.every((g) => g.gain.every((v) => Number.isFinite(v))),
    distinctGainVectors: distinct,
    topologiesWithTierMonotoneLatencyGain: mono,
    tierMonotonicityNote:
      "Observed, not required: latency gain depends on catalog hop pressure, bisection deficit and coordination share, which need not grow with tier for every topology.",
    coefficientsMatchM369: coeffMatch,
  };
}

// ---------------------------------------------------------------------------
// Adversarial probes
// ---------------------------------------------------------------------------

export type M388RejectionCode =
  | "REJECTED_INVALID_STATE"
  | "REJECTED_INVALID_CONTROL"
  | "REJECTED_INVALID_GAIN"
  | "REJECTED_UNKNOWN_TOPOLOGY"
  | "REJECTED_UNKNOWN_TIER";

export type M388RequestValidation =
  | { readonly ok: true }
  | { readonly ok: false; readonly decision: "REJECTED_FAIL_CLOSED"; readonly rejectionCodes: readonly M388RejectionCode[] };

export function validateFoundryRequest(req: { X0: unknown; U: unknown; topology: unknown; scaleTier: unknown; gain?: unknown }): M388RequestValidation {
  const codes = new Set<M388RejectionCode>();
  if (!isUnitVector(req.X0)) codes.add("REJECTED_INVALID_STATE");
  if (!isUnitVector(req.U)) codes.add("REJECTED_INVALID_CONTROL");
  if (!(M333_TOPOLOGIES as readonly unknown[]).includes(req.topology)) codes.add("REJECTED_UNKNOWN_TOPOLOGY");
  if (!(M333_SCALE_TIERS as readonly unknown[]).includes(req.scaleTier)) codes.add("REJECTED_UNKNOWN_TIER");
  if (req.gain !== undefined) {
    const g = req.gain;
    if (!Array.isArray(g) || g.length !== 5 || !g.every((v: unknown) => typeof v === "number" && Number.isFinite(v) && v >= 0)) {
      codes.add("REJECTED_INVALID_GAIN");
    }
  }
  if (codes.size > 0) return { ok: false, decision: "REJECTED_FAIL_CLOSED", rejectionCodes: [...codes].sort() };
  return { ok: true };
}

export interface M388AdversarialProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

export function runM388AdversarialProbes(): M388AdversarialProbeResult[] {
  const good = { X0: [0.2, 0.2, 0.2, 0.2, 0.2], U: [0.5, 0.5, 0.5, 0.5, 0.5], topology: "ring", scaleTier: "CELL" };
  const probes: Array<{ id: string; description: string; req: { X0: unknown; U: unknown; topology: unknown; scaleTier: unknown; gain?: unknown } }> = [
    { id: "ADV388_1", description: "state component above 1", req: { ...good, X0: [1.2, 0.2, 0.2, 0.2, 0.2] } },
    { id: "ADV388_2", description: "negative state component", req: { ...good, X0: [-0.1, 0.2, 0.2, 0.2, 0.2] } },
    { id: "ADV388_3", description: "NaN state component", req: { ...good, X0: [Number.NaN, 0.2, 0.2, 0.2, 0.2] } },
    { id: "ADV388_4", description: "state of wrong dimension", req: { ...good, X0: [0.2, 0.2, 0.2] } },
    { id: "ADV388_5", description: "control above 1", req: { ...good, U: [0.5, 0.5, 0.5, 0.5, 1.5] } },
    { id: "ADV388_6", description: "infinite control", req: { ...good, U: [0.5, Number.POSITIVE_INFINITY, 0.5, 0.5, 0.5] } },
    { id: "ADV388_7", description: "unknown topology", req: { ...good, topology: "hypercube" } },
    { id: "ADV388_8", description: "unknown scale tier", req: { ...good, scaleTier: "PLANET" } },
    { id: "ADV388_9", description: "negative foundry gain", req: { ...good, gain: [1, 1, -1, 1, 1] } },
    { id: "ADV388_10", description: "non-numeric foundry gain", req: { ...good, gain: [1, 1, "1", 1, 1] } },
    { id: "ADV388_11", description: "string state", req: { ...good, X0: "0.2,0.2,0.2,0.2,0.2" } },
  ];
  const results = probes.map((p) => {
    const v = validateFoundryRequest(p.req);
    return { probeId: p.id, description: p.description, rejectedFailClosed: !v.ok, rejectionCodes: v.ok ? [] : v.rejectionCodes };
  });
  const valid = validateFoundryRequest(good);
  results.push({ probeId: "ADV388_0", description: "valid request accepted (control)", rejectedFailClosed: valid.ok, rejectionCodes: [] });
  return results;
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M388Manifest {
  readonly contract: typeof M388_CONTRACT;
  readonly milestone: typeof M388_MILESTONE;
  readonly prPosition: typeof M388_PR_POSITION;
  readonly pass: typeof M388_PASS;
  readonly sequence: typeof M388_SEQUENCE;
  readonly dynamicsEquation: typeof M388_DYNAMICS_EQUATION;
  readonly upstreamDynamicsEquation: typeof M368_DYNAMICS_EQUATION;
  readonly valueDefinition: typeof M388_VALUE_DEFINITION;
  readonly stateComponents: typeof M388_STATE_COMPONENTS;
  readonly stateComponentMeanings: readonly { readonly component: string; readonly meaning: string }[];
  readonly newFiles: readonly string[];
  readonly upstream: readonly {
    readonly milestone: string;
    readonly contract: string;
    readonly manifestSha256: string;
    readonly liveImported: true;
  }[];
  readonly foundryCatalog: {
    readonly topologies: readonly FoundryTopologyId[];
    readonly scaleTiers: readonly FoundryScaleTier[];
    readonly entryCount: number;
    readonly gains: readonly M388FoundryGain[];
  };
  readonly structure: M388StructureChecks;
  readonly comparisons: readonly M388CaseComparison[];
  readonly comparisonCount: number;
  readonly allComparisonsBounded: boolean;
  readonly allComparisonsDeterministic: boolean;
  readonly meanFoundryVsUnmodulatedFinalDistance: number;
  readonly meanNonlinearVsLinearFinalDistance: number;
  readonly adversarialProbes: readonly M388AdversarialProbeResult[];
  readonly adversarialProbeCount: number;
  readonly adversarialAllRejected: boolean;
  readonly honesty: M388HonestyBlock;
  readonly honestyFooter: typeof M388_HONESTY_FOOTER;
  readonly m388FoundryNonlinearStateEquationsManifestSha256: string;
}

export function buildM388FoundryNonlinearStateEquationsManifest(): M388Manifest {
  const m333 = buildM333FoundryTopologyCatalogReport();
  const m368 = buildM368FiveScaleStateSpaceManifest();
  const m369 = buildM369NonlinearCouplingOperatorManifest();
  const m370 = buildM370DriftFieldRk4IntegratorManifest();
  const gains = buildFoundryGainTable();
  const structure = checkStructure(gains);
  const comparisons = runCaseComparisons(gains);
  const probes = runM388AdversarialProbes();
  const mean = (xs: number[]): number => round12(xs.reduce((a, v) => a + v, 0) / Math.max(1, xs.length));
  const body = {
    contract: M388_CONTRACT,
    milestone: M388_MILESTONE,
    prPosition: M388_PR_POSITION,
    pass: M388_PASS,
    sequence: M388_SEQUENCE,
    dynamicsEquation: M388_DYNAMICS_EQUATION,
    upstreamDynamicsEquation: M368_DYNAMICS_EQUATION,
    valueDefinition: M388_VALUE_DEFINITION,
    stateComponents: M388_STATE_COMPONENTS,
    stateComponentMeanings: M368_STATE_COMPONENT_DEFINITIONS.map((d) => ({ component: d.component as string, meaning: d.meaning })),
    newFiles: M388_NEW_FILES,
    upstream: [
      { milestone: "M333", contract: M333_CONTRACT as string, manifestSha256: m333.m333FoundryTopologyCatalogManifestSha256, liveImported: true as const },
      { milestone: "M368", contract: M368_CONTRACT as string, manifestSha256: m368.m368FiveScaleStateSpaceManifestSha256, liveImported: true as const },
      { milestone: "M369", contract: M369_CONTRACT as string, manifestSha256: m369.m369NonlinearCouplingOperatorManifestSha256, liveImported: true as const },
      { milestone: "M370", contract: M370_CONTRACT as string, manifestSha256: m370.m370DriftFieldRk4IntegratorManifestSha256, liveImported: true as const },
    ],
    foundryCatalog: {
      topologies: M333_TOPOLOGIES,
      scaleTiers: M333_SCALE_TIERS,
      entryCount: gains.length,
      gains,
    },
    structure,
    comparisons,
    comparisonCount: comparisons.length,
    allComparisonsBounded: comparisons.every((c) => c.bounded),
    allComparisonsDeterministic: comparisons.every((c) => c.deterministic),
    meanFoundryVsUnmodulatedFinalDistance: mean(comparisons.map((c) => c.foundryVsUnmodulatedFinalDistance)),
    meanNonlinearVsLinearFinalDistance: mean(comparisons.map((c) => c.nonlinearVsLinearFinalDistance)),
    adversarialProbes: probes,
    adversarialProbeCount: probes.length,
    adversarialAllRejected: probes.every((p) => p.rejectedFailClosed),
    honesty: M388_HONESTY,
    honestyFooter: M388_HONESTY_FOOTER,
  };
  return { ...body, m388FoundryNonlinearStateEquationsManifestSha256: canonicalSha256(body) };
}

export interface M388ManifestVerification {
  readonly verified: boolean;
  readonly rejectionCodes: readonly string[];
}

export function verifyM388Manifest(candidate: unknown): M388ManifestVerification {
  const codes: string[] = [];
  if (candidate === null || typeof candidate !== "object" || Array.isArray(candidate)) {
    return { verified: false, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] };
  }
  const c = candidate as Record<string, unknown>;
  const digest = c.m388FoundryNonlinearStateEquationsManifestSha256;
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(c)) if (k !== "m388FoundryNonlinearStateEquationsManifestSha256") body[k] = c[k];
  if (typeof digest !== "string" || digest !== canonicalSha256(body)) codes.push("REJECTED_DIGEST_MISMATCH");
  if (c.contract !== M388_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  const h = c.honesty as Record<string, unknown> | undefined;
  if (!h || h.canOverrideCpuGate !== false || h.virtualSiliconMode !== "SIMULATION_ONLY" || h.evidenceOnly !== true || h.physicalSiliconRequired !== false) {
    codes.push("REJECTED_HONESTY_INVARIANT_VIOLATION");
  }
  if (c.allComparisonsBounded !== true || c.adversarialAllRejected !== true) codes.push("REJECTED_GATE_NOT_PASSED");
  return { verified: codes.length === 0, rejectionCodes: codes };
}
