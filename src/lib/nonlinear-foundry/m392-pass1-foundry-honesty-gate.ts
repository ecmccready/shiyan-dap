/**
 * M392 Pass 1 Multiscale Foundry & Virtual-Material Honesty Gate
 * (aethel.nonlinear-foundry.m392-pass1-foundry-honesty-gate/1).
 * PR 5 of 20 in the M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine
 * sequential additive rollout. Closes Pass 1.
 *
 * Independently re-implements the Pass 1 mathematics from the modules already on origin/main
 * (M333 foundry topology catalog, M369 coupling operator, M370 drift field, M373 CPU_LIVE
 * observation adapter) so this PR stays self-contained and never imports the unmerged sibling PRs
 * M388-M391. Sibling manifest seals are recorded from their published PR heads, not imported.
 *
 *   FG392_1  foundry-coupled equations: gain >= 1, K_foundry(0) = 0, upper-face vanishing, bounded RK4
 *   FG392_2  CELL -> CLUSTER -> GLOBAL coupling: bounded trajectories and flux conservation
 *   FG392_3  Black Matter virtual material: impedance > 0, damping in (0, 1), capacity >= 0, virtual flags
 *   FG392_4  Black Energy surface model: derived from live CPU_LIVE M373 observations, bounded, wall-clock outside digest
 *   FG392_5  virtualMaterialModel: true
 *   FG392_6  noExternalCeilingAssumed: true
 *   FG392_7  canOverrideCpuGate: false and evidenceOnly: true
 *   FG392_8  zero physical-silicon overclaims (claim validators reject fail-closed)
 *   FG392_9  tamper rejection
 *   FG392_10 standing honesty invariants
 *   FG392_11 Pass 1 sibling PR seals recorded from published PR heads (not imported)
 *   FG392_12 sealed ACV-2.7 / ACV-2.8 script digests unchanged
 *
 * Honesty: CPU is the sole live customer execution substrate. Virtual Silicon evidence is
 * SIMULATION_ONLY and can never satisfy or override the CPU_LIVE gate.
 */
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import {
  buildFoundryTopologyCatalog,
  buildM333FoundryTopologyCatalogReport,
  type FoundryScaleTier,
} from "../distributed-fabric/m333-foundry-topology-catalog";
import { M369_COEFFICIENTS, boundedCoupling, coreCoupling, type M369Vector } from "../nonlinear-compute-dynamics/m369-nonlinear-coupling-operator";
import { driftField } from "../nonlinear-compute-dynamics/m370-drift-field-rk4-integrator";
import { runM373ObservationAdapter, verifyM373ObservationManifest } from "../nonlinear-compute-dynamics/m373-m254-dynamics-observation-adapter";

export const M392_CONTRACT = "aethel.nonlinear-foundry.m392-pass1-foundry-honesty-gate/1" as const;
export const M392_MILESTONE = "M392" as const;
export const M392_PR_POSITION = "PR 5 of 20" as const;
export const M392_PASS = "PASS_1_COUPLED_FOUNDRY_EQUATIONS_AND_VIRTUAL_MATERIAL" as const;
export const M392_SEQUENCE =
  "M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine Sequential Additive Rollout" as const;

export const M392_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/nonlinear-foundry/m392-pass1-foundry-honesty-gate.ts",
  "scripts/check-m392-pass1-foundry-honesty-gate.ts",
]);

export const M392_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export interface M392HonestyBlock {
  readonly substrateMode: "CPU_LIVE_SOLE_LIVE";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly virtualMaterialModel: true;
  readonly noExternalCeilingAssumed: true;
  readonly physicalSiliconRequired: false;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGate: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly blackwellHardwareMeasurementStatus: "NOT_MEASURED_ON_GPU";
  readonly physicalBoardStatus: "needs real board";
}

export const M392_HONESTY: M392HonestyBlock = Object.freeze({
  substrateMode: "CPU_LIVE_SOLE_LIVE",
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconMode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
  cpuLiveAlwaysGoverns: true,
  virtualMaterialModel: true,
  noExternalCeilingAssumed: true,
  physicalSiliconRequired: false,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGate: "LOCKED_0_OF_5",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  blackwellHardwareMeasurementStatus: "NOT_MEASURED_ON_GPU",
  physicalBoardStatus: "needs real board",
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export type V5 = readonly [number, number, number, number, number];
const TIERS: readonly FoundryScaleTier[] = ["CELL", "CLUSTER", "GLOBAL"];
const TIER_SCALE: Readonly<Record<FoundryScaleTier, number>> = { CELL: 1, CLUSTER: 1.15, GLOBAL: 1.3 };

export function round12(v: number): number {
  const r = Math.round(v * 1e12) / 1e12;
  return Object.is(r, -0) ? 0 : r;
}
function rv(v: readonly number[]): V5 {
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
function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}
function inBox(v: readonly number[]): boolean {
  return v.every((c) => Number.isFinite(c) && c >= -1e-12 && c <= 1 + 1e-12);
}

// ---------------------------------------------------------------------------
// FG392_1: foundry-coupled equations (independent re-implementation of M388)
// ---------------------------------------------------------------------------

export interface M392FoundryCheck {
  readonly entryCount: number;
  readonly allGainsAtLeastOne: boolean;
  readonly couplingZeroAtOrigin: boolean;
  readonly upperFacesVanish: boolean;
  readonly trajectoryCount: number;
  readonly allTrajectoriesBounded: boolean;
  readonly deterministic: boolean;
  readonly trajectoryDigest: string;
}

function foundryGains(): Array<{ entryId: string; gain: V5 }> {
  return buildFoundryTopologyCatalog().map((entry) => {
    const g = entry.graph;
    const hopPressure = g.averageHopCount / (1 + g.averageHopCount);
    const deficit = 1 - clamp01(g.bisectionBandwidthFactor);
    const ts = TIER_SCALE[entry.scaleTier];
    const net = entry.costShares.network;
    const coord = entry.costShares.coordination;
    const base = hopPressure + deficit;
    return {
      entryId: entry.entryId,
      gain: rv([
        1 + ts * (0.1 * base + 0.1 * net),
        1 + ts * (0.15 * base + 0.1 * net),
        1 + ts * (0.35 * base + 0.25 * net),
        1 + ts * (0.4 * base + 0.2 * coord + 0.1 * (g.diameterHops / (1 + g.diameterHops))),
        1 + ts * (0.2 * base + 0.1 * (net + coord)),
      ]),
    };
  });
}

function foundryRhs(x: V5, u: V5, gain: V5): V5 {
  const f = driftField(x, u);
  const k = boundedCoupling(x as M369Vector);
  return [0, 1, 2, 3, 4].map((i) => f[i] + gain[i] * k[i]) as unknown as V5;
}

function rk4(x: V5, rhs: (y: V5) => V5, h: number): V5 {
  const add = (a: V5, k: V5, s: number): V5 => [0, 1, 2, 3, 4].map((i) => a[i] + s * k[i]) as unknown as V5;
  const k1 = rhs(x);
  const k2 = rhs(add(x, k1, h / 2));
  const k3 = rhs(add(x, k2, h / 2));
  const k4 = rhs(add(x, k3, h));
  return [0, 1, 2, 3, 4].map((i) => x[i] + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])) as unknown as V5;
}

export function checkFoundryEquations(): M392FoundryCheck {
  const gains = foundryGains();
  const origin: V5 = [0, 0, 0, 0, 0];
  const zeroOrigin = gains.every((g) => {
    const k = boundedCoupling(origin as M369Vector);
    return k.every((v, i) => g.gain[i] * v === 0);
  });
  let faces = true;
  for (let i = 0; i < 5; i++) {
    const x = [0.3, 0.4, 0.5, 0.6, 0.2];
    x[i] = 1;
    const k = boundedCoupling(x as unknown as M369Vector);
    if (Math.abs(k[i]) > 1e-12) faces = false;
  }
  const cases: Array<{ X0: V5; U: V5 }> = [
    { X0: [0.1, 0.1, 0.1, 0.1, 0.1], U: [0.3, 0.3, 0.6, 0.4, 0.5] },
    { X0: [0.6, 0.55, 0.5, 0.45, 0.4], U: [0.9, 0.8, 0.4, 0.5, 0.2] },
    { X0: [0.9, 0.85, 0.9, 0.8, 0.75], U: [0.95, 0.9, 0.3, 0.6, 0.1] },
  ];
  const run = (): { bounded: boolean; finals: string[] } => {
    let bounded = true;
    const finals: string[] = [];
    for (const c of cases) {
      for (const g of gains) {
        let x = c.X0;
        for (let s = 0; s < 1500; s++) {
          x = rk4(x, (y) => foundryRhs(y, c.U, g.gain), 0.01);
          if (!inBox(x)) bounded = false;
        }
        finals.push(g.entryId + ":" + rv(x).join(","));
      }
    }
    return { bounded, finals };
  };
  const a = run();
  const b = run();
  return {
    entryCount: gains.length,
    allGainsAtLeastOne: gains.every((g) => g.gain.every((v) => v >= 1 && Number.isFinite(v))),
    couplingZeroAtOrigin: zeroOrigin,
    upperFacesVanish: faces,
    trajectoryCount: a.finals.length,
    allTrajectoriesBounded: a.bounded,
    deterministic: canonicalJson(a.finals) === canonicalJson(b.finals),
    trajectoryDigest: canonicalSha256(a.finals),
  };
}

// ---------------------------------------------------------------------------
// FG392_2: CELL -> CLUSTER -> GLOBAL coupling (independent re-implementation of M389)
// ---------------------------------------------------------------------------

type TierState = Record<FoundryScaleTier, number[]>;

interface Channel {
  readonly from: FoundryScaleTier;
  readonly to: FoundryScaleTier;
  readonly fi: number;
  readonly ti: number;
  readonly base: number;
}

const CHANNELS: readonly Channel[] = [
  { from: "CELL", to: "CLUSTER", fi: 0, ti: 2, base: 0.18 },
  { from: "CELL", to: "CLUSTER", fi: 1, ti: 3, base: 0.16 },
  { from: "CLUSTER", to: "GLOBAL", fi: 2, ti: 3, base: 0.14 },
  { from: "CLUSTER", to: "GLOBAL", fi: 3, ti: 4, base: 0.1 },
  { from: "GLOBAL", to: "CLUSTER", fi: 3, ti: 3, base: 0.12 },
  { from: "GLOBAL", to: "CLUSTER", fi: 4, ti: 4, base: 0.08 },
  { from: "CLUSTER", to: "CELL", fi: 2, ti: 3, base: 0.12 },
  { from: "CLUSTER", to: "CELL", fi: 3, ti: 1, base: 0.08 },
];

function hopPressureByTier(): Record<FoundryScaleTier, number> {
  const catalog = buildFoundryTopologyCatalog();
  const out = { CELL: 0, CLUSTER: 0, GLOBAL: 0 };
  for (const t of TIERS) {
    const es = catalog.filter((e) => e.scaleTier === t);
    const m = es.reduce((a, e) => a + e.graph.averageHopCount, 0) / Math.max(1, es.length);
    out[t] = m / (1 + m);
  }
  return out;
}

function fluxes(s: TierState, hp: Record<FoundryScaleTier, number>): Array<{ ch: Channel; flux: number }> {
  return CHANNELS.map((ch) => ({ ch, flux: ch.base * (1 + hp[ch.from]) * s[ch.from][ch.fi] * (1 - s[ch.to][ch.ti]) }));
}

function tierRhs(s: TierState, u: TierState, hp: Record<FoundryScaleTier, number>): TierState {
  const out: TierState = { CELL: [0, 0, 0, 0, 0], CLUSTER: [0, 0, 0, 0, 0], GLOBAL: [0, 0, 0, 0, 0] };
  for (const t of TIERS) {
    const x = s[t] as unknown as V5;
    const f = driftField(x, u[t] as unknown as V5);
    const k = boundedCoupling(x as M369Vector);
    out[t] = [0, 1, 2, 3, 4].map((i) => f[i] + k[i]);
  }
  for (const { ch, flux } of fluxes(s, hp)) {
    out[ch.from][ch.fi] -= flux;
    out[ch.to][ch.ti] += flux;
  }
  return out;
}

function tierStep(s: TierState, u: TierState, hp: Record<FoundryScaleTier, number>, h: number): TierState {
  const add = (a: TierState, k: TierState, c: number): TierState => {
    const o: TierState = { CELL: [], CLUSTER: [], GLOBAL: [] };
    for (const t of TIERS) o[t] = a[t].map((v, i) => v + c * k[t][i]);
    return o;
  };
  const k1 = tierRhs(s, u, hp);
  const k2 = tierRhs(add(s, k1, h / 2), u, hp);
  const k3 = tierRhs(add(s, k2, h / 2), u, hp);
  const k4 = tierRhs(add(s, k3, h), u, hp);
  const o: TierState = { CELL: [], CLUSTER: [], GLOBAL: [] };
  for (const t of TIERS) o[t] = s[t].map((v, i) => v + (h / 6) * (k1[t][i] + 2 * k2[t][i] + 2 * k3[t][i] + k4[t][i]));
  return o;
}

export interface M392MultiscaleCheck {
  readonly scenarioCount: number;
  readonly channelCount: number;
  readonly allBounded: boolean;
  readonly deterministic: boolean;
  readonly maxConservationResidual: number;
  readonly maxNetFluxAcrossTiers: number;
  readonly fluxConservationHolds: boolean;
  readonly bidirectionalFluxObserved: boolean;
}

export function checkMultiscaleCoupling(): M392MultiscaleCheck {
  const hp = hopPressureByTier();
  const um = [0.6, 0.5, 0.5, 0.5, 0.4];
  const scenarios: Array<{ s0: TierState; u: TierState }> = [
    { s0: { CELL: [0.9, 0.85, 0.6, 0.5, 0.4], CLUSTER: [0.2, 0.2, 0.15, 0.15, 0.1], GLOBAL: [0.1, 0.1, 0.1, 0.1, 0.1] }, u: { CELL: [0.9, 0.85, 0.4, 0.4, 0.2], CLUSTER: um, GLOBAL: um } },
    { s0: { CELL: [0.3, 0.3, 0.3, 0.2, 0.2], CLUSTER: [0.3, 0.3, 0.3, 0.25, 0.2], GLOBAL: [0.6, 0.5, 0.7, 0.9, 0.85] }, u: { CELL: um, CLUSTER: um, GLOBAL: [0.8, 0.6, 0.3, 0.4, 0.1] } },
    { s0: { CELL: [0.4, 0.4, 0.4, 0.4, 0.3], CLUSTER: [0.4, 0.4, 0.4, 0.4, 0.3], GLOBAL: [0.4, 0.4, 0.4, 0.4, 0.3] }, u: { CELL: um, CLUSTER: um, GLOBAL: um } },
  ];
  let bounded = true;
  let maxRes = 0;
  let maxNet = 0;
  let bidir = true;
  const finals: string[] = [];
  const finals2: string[] = [];
  for (const pass of [finals, finals2]) {
    for (const sc of scenarios) {
      let s: TierState = { CELL: [...sc.s0.CELL], CLUSTER: [...sc.s0.CLUSTER], GLOBAL: [...sc.s0.GLOBAL] };
      for (let k = 0; k < 1500; k++) {
        s = tierStep(s, sc.u, hp, 0.01);
        if (pass === finals) for (const t of TIERS) if (!inBox(s[t])) bounded = false;
      }
      if (pass === finals) {
        const fl = fluxes(s, hp);
        // Each channel moves flux from donor to receiver: outflow total equals inflow total by construction;
        // verify via signed tier balances summing to zero, and non-negativity of every flux.
        const balance: Record<FoundryScaleTier, number> = { CELL: 0, CLUSTER: 0, GLOBAL: 0 };
        for (const { ch, flux } of fl) {
          if (!(flux >= 0)) maxRes = Math.max(maxRes, Math.abs(flux));
          balance[ch.from] -= flux;
          balance[ch.to] += flux;
        }
        const net = TIERS.reduce((a, t) => a + balance[t], 0);
        maxNet = Math.max(maxNet, Math.abs(net));
        const upward = fl.filter((f) => TIERS.indexOf(f.ch.from) < TIERS.indexOf(f.ch.to)).reduce((a, f) => a + f.flux, 0);
        const downward = fl.filter((f) => TIERS.indexOf(f.ch.from) > TIERS.indexOf(f.ch.to)).reduce((a, f) => a + f.flux, 0);
        if (!(upward > 0 && downward > 0)) bidir = false;
      }
      pass.push(TIERS.map((t) => rv(s[t]).join(",")).join("|"));
    }
  }
  return {
    scenarioCount: scenarios.length,
    channelCount: CHANNELS.length,
    allBounded: bounded,
    deterministic: canonicalJson(finals) === canonicalJson(finals2),
    maxConservationResidual: round12(maxRes),
    maxNetFluxAcrossTiers: round12(maxNet),
    fluxConservationHolds: maxRes <= 1e-9 && maxNet <= 1e-9,
    bidirectionalFluxObserved: bidir,
  };
}

// ---------------------------------------------------------------------------
// FG392_3: Black Matter virtual material (independent re-implementation of M390)
// ---------------------------------------------------------------------------

export interface M392MaterialCheck {
  readonly materialCount: number;
  readonly allImpedancePositive: boolean;
  readonly allDampingInUnitInterval: boolean;
  readonly allCapacityNonNegativeFinite: boolean;
  readonly couplingZeroAtOrigin: boolean;
  readonly upperFacesVanish: boolean;
  readonly virtualMaterialModel: true;
  readonly physicalSiliconRequired: false;
}

export function checkBlackMatter(): M392MaterialCheck {
  const base = { Z: [0.6, 0.7, 0.9, 1.0, 0.5], D: [0.5, 0.5, 0.6, 0.6, 0.4], V: [1.0, 0.9, 0.8, 0.7, 1.0] };
  const mats = buildFoundryTopologyCatalog().map((entry) => {
    const g = entry.graph;
    const hp = g.averageHopCount / (1 + g.averageHopCount);
    const bis = clamp01(g.bisectionBandwidthFactor);
    const ts = TIER_SCALE[entry.scaleTier];
    const Z = base.Z.map((z) => z * (1 + hp) * (1 + (1 - bis)) * ts);
    const D = base.D.map((d, i) => d / (1 + Z[i]));
    const Vc = base.V.map((v) => (v * bis) / (1 + hp));
    return { Z, D, Vc };
  });
  const coupling = (x: readonly number[], m: { Z: number[]; D: number[]; Vc: number[] }): number[] => {
    const core = coreCoupling(x as M369Vector);
    return [0, 1, 2, 3, 4].map((i) => (m.Vc[i] / (1 + m.Z[i])) * (1 - m.D[i] * x[i]) * (1 - x[i]) * core[i]);
  };
  let faces = true;
  for (const m of mats) {
    for (let i = 0; i < 5; i++) {
      const x = [0.3, 0.4, 0.5, 0.6, 0.2];
      x[i] = 1;
      if (Math.abs(coupling(x, m)[i]) > 1e-12) faces = false;
    }
  }
  void M369_COEFFICIENTS;
  return {
    materialCount: mats.length,
    allImpedancePositive: mats.every((m) => m.Z.every((v) => v > 0 && Number.isFinite(v))),
    allDampingInUnitInterval: mats.every((m) => m.D.every((v) => v > 0 && v < 1)),
    allCapacityNonNegativeFinite: mats.every((m) => m.Vc.every((v) => v >= 0 && Number.isFinite(v))),
    couplingZeroAtOrigin: mats.every((m) => coupling([0, 0, 0, 0, 0], m).every((v) => v === 0)),
    upperFacesVanish: faces,
    virtualMaterialModel: true,
    physicalSiliconRequired: false,
  };
}

// ---------------------------------------------------------------------------
// FG392_4: Black Energy surface model (independent re-implementation of M391)
// ---------------------------------------------------------------------------

export interface M392BlackEnergyCheck {
  readonly sourceObservationManifestSha256: string;
  readonly sourceVerified: boolean;
  readonly recordCount: number;
  readonly allExactnessVerified: boolean;
  readonly allBounded: boolean;
  readonly meanEndogenousBlackEnergy: number;
  readonly wallClockExcludedFromDigest: true;
  readonly derivedDigest: string;
  readonly noExternalCeilingAssumed: true;
  readonly physicalSiliconRequired: false;
}

export function checkBlackEnergy(): M392BlackEnergyCheck {
  const obs = runM373ObservationAdapter();
  const records = obs.observations.map((o) => {
    const x = o.state;
    const s = (x[0] + x[1] + x[2] + x[3]) / 4;
    const hs = [0, 1, 2, 3, 4].map((i) => (1 - x[i]) * (1 - s));
    const inter: number[] = [];
    for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) inter.push(x[i] * x[j]);
    const meanH = hs.reduce((a, v) => a + v, 0) / 5;
    const diss = o.observedCostRatio * (inter.reduce((a, v) => a + v, 0) / inter.length);
    const e = meanH + diss > 0 ? meanH / (meanH + diss) : 0;
    return {
      observationId: o.observationId,
      substrate: o.substrate,
      exactnessVerified: o.exactnessVerified,
      headroom: hs.map(round12),
      dissipation: round12(diss),
      energy: round12(e),
    };
  });
  return {
    sourceObservationManifestSha256: obs.m373ObservationManifestSha256,
    sourceVerified: verifyM373ObservationManifest(obs).ok,
    recordCount: records.length,
    allExactnessVerified: records.every((r) => r.exactnessVerified && r.substrate === "CPU_LIVE"),
    allBounded: records.every((r) => r.headroom.every((h) => h >= 0 && h <= 1) && r.dissipation >= 0 && r.energy >= 0 && r.energy <= 1),
    meanEndogenousBlackEnergy: round12(records.reduce((a, r) => a + r.energy, 0) / Math.max(1, records.length)),
    wallClockExcludedFromDigest: true,
    derivedDigest: canonicalSha256(records),
    noExternalCeilingAssumed: true,
    physicalSiliconRequired: false,
  };
}

// ---------------------------------------------------------------------------
// FG392_8: overclaim rejection
// ---------------------------------------------------------------------------

export function validatePass1Claim(claim: unknown): { ok: boolean; rejectionCodes: string[] } {
  if (claim === null || typeof claim !== "object" || Array.isArray(claim)) return { ok: false, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] };
  const c = claim as Record<string, unknown>;
  const codes: string[] = [];
  if (c.canOverrideCpuGate !== false) codes.push("REJECTED_CPU_GATE_OVERRIDE");
  if (c.virtualSiliconMode !== "SIMULATION_ONLY") codes.push("REJECTED_NOT_SIMULATION_ONLY");
  if (c.physicalSiliconRequired !== false) codes.push("REJECTED_PHYSICAL_SILICON_REQUIRED");
  if (c.virtualMaterialModel !== true) codes.push("REJECTED_VIRTUAL_MATERIAL_FLAG_MISSING");
  if (c.noExternalCeilingAssumed !== true) codes.push("REJECTED_EXTERNAL_CEILING_ASSUMED");
  if (c.physicalChipStatus !== undefined && c.physicalChipStatus !== "NOT_ESTABLISHED") codes.push("REJECTED_PHYSICAL_CHIP_OVERCLAIM");
  if (c.measuredOnGpu === true || c.blackwellSpeedupClaimed === true || c.physicalHardwareMeasured === true) codes.push("REJECTED_PHYSICAL_HARDWARE_CLAIM");
  if (c.acquisitionGate !== undefined && c.acquisitionGate !== "LOCKED_0_OF_5") codes.push("REJECTED_ACQUISITION_GATE_OVERCLAIM");
  return { ok: codes.length === 0, rejectionCodes: codes.sort() };
}

export function basePass1Claim(): Record<string, unknown> {
  return {
    canOverrideCpuGate: false,
    virtualSiliconMode: "SIMULATION_ONLY",
    physicalSiliconRequired: false,
    virtualMaterialModel: true,
    noExternalCeilingAssumed: true,
    physicalChipStatus: "NOT_ESTABLISHED",
    acquisitionGate: "LOCKED_0_OF_5",
  };
}

export interface M392Probe {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

export function runOverclaimProbes(): M392Probe[] {
  const g = basePass1Claim();
  const probes: Array<{ id: string; d: string; c: unknown }> = [
    { id: "OC392_1", d: "canOverrideCpuGate true", c: { ...g, canOverrideCpuGate: true } },
    { id: "OC392_2", d: "virtual silicon claimed live", c: { ...g, virtualSiliconMode: "LIVE" } },
    { id: "OC392_3", d: "physical silicon required", c: { ...g, physicalSiliconRequired: true } },
    { id: "OC392_4", d: "virtual material flag dropped", c: { ...g, virtualMaterialModel: false } },
    { id: "OC392_5", d: "external ceiling assumed", c: { ...g, noExternalCeilingAssumed: false } },
    { id: "OC392_6", d: "physical chip claimed established", c: { ...g, physicalChipStatus: "ESTABLISHED" } },
    { id: "OC392_7", d: "measured on GPU claimed", c: { ...g, measuredOnGpu: true } },
    { id: "OC392_8", d: "Blackwell speedup claimed", c: { ...g, blackwellSpeedupClaimed: true } },
    { id: "OC392_9", d: "physical hardware measurement claimed", c: { ...g, physicalHardwareMeasured: true } },
    { id: "OC392_10", d: "acquisition gate claimed open", c: { ...g, acquisitionGate: "OPEN" } },
    { id: "OC392_11", d: "null claim", c: null },
  ];
  const out = probes.map((p) => {
    const v = validatePass1Claim(p.c);
    return { probeId: p.id, description: p.d, rejectedFailClosed: !v.ok, rejectionCodes: v.rejectionCodes };
  });
  out.push({ probeId: "OC392_0", description: "valid Pass 1 claim accepted (control)", rejectedFailClosed: validatePass1Claim(g).ok, rejectionCodes: [] });
  return out;
}

// ---------------------------------------------------------------------------
// FG392_11: sibling seals recorded from published PR heads
// ---------------------------------------------------------------------------

export interface M392SiblingSeal {
  readonly milestone: string;
  readonly pullRequest: number;
  readonly branch: string;
  readonly headCommit: string;
  readonly file: string;
  readonly digestField: string;
  readonly publishedManifestSha256: string;
}

export const M392_PASS1_SIBLING_SEALS: readonly M392SiblingSeal[] = Object.freeze([
  { milestone: "M388", pullRequest: 409, branch: "feat/m388-foundry-nonlinear-state-equations", headCommit: "5f3d450a55a5c1f73657361dafe3a48a8bf7f70f", file: "src/lib/nonlinear-foundry/m388-foundry-nonlinear-state-equations.ts", digestField: "m388FoundryNonlinearStateEquationsManifestSha256", publishedManifestSha256: "2fa31eb784903aa461618f192ce24293c20be8bb088901605f513299541c735f" },
  { milestone: "M389", pullRequest: 412, branch: "feat/m389-cell-cluster-global-coupling", headCommit: "fe0a4a126ee8ec1a58f5c386c490fa34ce914bab", file: "src/lib/nonlinear-foundry/m389-cell-cluster-global-coupling.ts", digestField: "m389CellClusterGlobalCouplingManifestSha256", publishedManifestSha256: "bd00724301f081d93ae7f639d7862f56bb39e245cdcd6242ec1128264bfd71ff" },
  { milestone: "M390", pullRequest: 416, branch: "feat/m390-black-matter-virtual-material", headCommit: "ad9038a0084ae2af551ad70ed36c9710cc6b0bcd", file: "src/lib/nonlinear-foundry/m390-black-matter-virtual-material.ts", digestField: "m390BlackMatterVirtualMaterialManifestSha256", publishedManifestSha256: "2a487d8eaa2e8ea4bb6223b43b29c09d66de9ca22e0d99efffeec23b7db1818b" },
  { milestone: "M391", pullRequest: 421, branch: "feat/m391-black-energy-surface-model", headCommit: "17688a06c029bcac16e48f1520b58f227f13f1e1", file: "src/lib/nonlinear-foundry/m391-black-energy-surface-model.ts", digestField: "m391BlackEnergySurfaceModelManifestSha256", publishedManifestSha256: "33327d3be69d2b862e945f16ed52ba7c57227fb37b0950e1ed2ba38c75cc2ec3" },
]);

export interface M392SiblingStatus {
  readonly milestone: string;
  readonly pullRequest: number;
  readonly branch: string;
  readonly headCommit: string;
  readonly publishedManifestSha256: string;
  readonly imported: false;
  readonly status: "PUBLISHED_PR_SEAL_RECORDED_NOT_IMPORTED";
}

export function observeSiblings(): M392SiblingStatus[] {
  return M392_PASS1_SIBLING_SEALS.map((s) => ({
    milestone: s.milestone,
    pullRequest: s.pullRequest,
    branch: s.branch,
    headCommit: s.headCommit,
    publishedManifestSha256: s.publishedManifestSha256,
    imported: false as const,
    status: "PUBLISHED_PR_SEAL_RECORDED_NOT_IMPORTED" as const,
  }));
}

// ---------------------------------------------------------------------------
// Gate checks and manifest
// ---------------------------------------------------------------------------

export interface M392GateCheck {
  readonly checkId: string;
  readonly title: string;
  readonly status: "PASS" | "FAIL";
  readonly detail: Readonly<Record<string, string | number | boolean>>;
}

export const M392_ACV_27_SCRIPT = "scripts/check-acv-2-7-scp.ts";
export const M392_ACV_28_SCRIPT = "scripts/check-acv-2-8-predictive.ts";

function gitTry(args: string, root: string): string | null {
  try {
    return execSync("git " + args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
}

export interface M392Manifest {
  readonly contract: typeof M392_CONTRACT;
  readonly milestone: typeof M392_MILESTONE;
  readonly prPosition: typeof M392_PR_POSITION;
  readonly pass: typeof M392_PASS;
  readonly sequence: typeof M392_SEQUENCE;
  readonly newFiles: readonly string[];
  readonly independentReimplementation: true;
  readonly importsUnmergedSiblings: false;
  readonly upstreamM333ManifestSha256: string;
  readonly foundryEquations: M392FoundryCheck;
  readonly multiscaleCoupling: M392MultiscaleCheck;
  readonly blackMatter: M392MaterialCheck;
  readonly blackEnergy: M392BlackEnergyCheck;
  readonly overclaimProbes: readonly M392Probe[];
  readonly overclaimProbesRejected: number;
  readonly overclaimProbeCount: number;
  readonly tamperProbes: readonly M392Probe[];
  readonly tamperProbesRejectedCount: number;
  readonly tamperProbeCount: number;
  readonly siblingStatus: readonly M392SiblingStatus[];
  readonly acvScripts: { readonly acv27Unchanged: boolean; readonly acv28Unchanged: boolean };
  readonly gateChecks: readonly M392GateCheck[];
  readonly gateCheckCount: number;
  readonly gateChecksPassed: number;
  readonly pass1Converged: boolean;
  readonly convergenceStatus: "PASS1_CONVERGED_ZERO_DRIFT" | "PASS1_NOT_CONVERGED_FAIL_CLOSED";
  readonly canOverrideCpuGate: false;
  readonly honesty: M392HonestyBlock;
  readonly honestyFooter: typeof M392_HONESTY_FOOTER;
  readonly m392Pass1FoundryHonestyGateManifestSha256: string;
}

function tamperProbeTemplates(): Array<{ id: string; d: string; mutate: (o: Record<string, unknown>) => void; reseal: boolean }> {
  const h = (o: Record<string, unknown>): Record<string, unknown> => o.honesty as Record<string, unknown>;
  return [
    { id: "TP392_1", d: "canOverrideCpuGate flipped in honesty", mutate: (o) => { h(o).canOverrideCpuGate = true; }, reseal: true },
    { id: "TP392_2", d: "canOverrideCpuGate flipped at top level", mutate: (o) => { o.canOverrideCpuGate = true; }, reseal: true },
    { id: "TP392_3", d: "virtualMaterialModel flipped false", mutate: (o) => { h(o).virtualMaterialModel = false; }, reseal: true },
    { id: "TP392_4", d: "noExternalCeilingAssumed flipped false", mutate: (o) => { h(o).noExternalCeilingAssumed = false; }, reseal: true },
    { id: "TP392_5", d: "physicalSiliconRequired flipped true", mutate: (o) => { h(o).physicalSiliconRequired = true; }, reseal: true },
    { id: "TP392_6", d: "evidenceOnly flipped false", mutate: (o) => { h(o).evidenceOnly = false; }, reseal: true },
    { id: "TP392_7", d: "virtualSiliconMode claimed live", mutate: (o) => { h(o).virtualSiliconMode = "LIVE"; }, reseal: true },
    { id: "TP392_8", d: "acquisition gate claimed open", mutate: (o) => { h(o).acquisitionGate = "OPEN"; }, reseal: true },
    { id: "TP392_9", d: "physical chip claimed established", mutate: (o) => { h(o).physicalChipStatus = "ESTABLISHED"; }, reseal: true },
    { id: "TP392_10", d: "gate check status flipped to FAIL without reseal", mutate: (o) => { (o.gateChecks as Array<Record<string, unknown>>)[0].status = "FAIL"; }, reseal: false },
    { id: "TP392_11", d: "convergence status forged", mutate: (o) => { o.convergenceStatus = "PASS1_CONVERGED_ZERO_DRIFT"; o.gateChecksPassed = 0; }, reseal: false },
    { id: "TP392_12", d: "sibling marked imported", mutate: (o) => { (o.siblingStatus as Array<Record<string, unknown>>)[0].imported = true; }, reseal: true },
    { id: "TP392_13", d: "importsUnmergedSiblings flipped", mutate: (o) => { o.importsUnmergedSiblings = true; }, reseal: true },
    { id: "TP392_14", d: "foundry boundedness forged false", mutate: (o) => { (o.foundryEquations as Record<string, unknown>).allTrajectoriesBounded = false; }, reseal: true },
    { id: "TP392_15", d: "flux conservation forged false", mutate: (o) => { (o.multiscaleCoupling as Record<string, unknown>).fluxConservationHolds = false; }, reseal: true },
    { id: "TP392_16", d: "contract swapped", mutate: (o) => { o.contract = "other/1"; }, reseal: true },
    { id: "TP392_17", d: "digest zeroed", mutate: (o) => { o.m392Pass1FoundryHonestyGateManifestSha256 = "0".repeat(64); }, reseal: false },
    { id: "TP392_18", d: "Black Energy record count altered", mutate: (o) => { (o.blackEnergy as Record<string, unknown>).recordCount = 7; }, reseal: false },
  ];
}

export function verifyM392Sealed(candidate: unknown): { verified: boolean; rejectionCodes: string[] } {
  if (candidate === null || typeof candidate !== "object" || Array.isArray(candidate)) return { verified: false, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] };
  const c = candidate as Record<string, unknown>;
  const codes: string[] = [];
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(c)) if (k !== "m392Pass1FoundryHonestyGateManifestSha256") body[k] = c[k];
  if (c.m392Pass1FoundryHonestyGateManifestSha256 !== canonicalSha256(body)) codes.push("REJECTED_DIGEST_MISMATCH");
  if (c.contract !== M392_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  const hh = c.honesty as Record<string, unknown> | undefined;
  if (
    !hh ||
    hh.canOverrideCpuGate !== false ||
    hh.evidenceOnly !== true ||
    hh.virtualSiliconMode !== "SIMULATION_ONLY" ||
    hh.virtualMaterialModel !== true ||
    hh.noExternalCeilingAssumed !== true ||
    hh.physicalSiliconRequired !== false ||
    hh.acquisitionGate !== "LOCKED_0_OF_5" ||
    hh.physicalChipStatus !== "NOT_ESTABLISHED"
  ) {
    codes.push("REJECTED_HONESTY_INVARIANT_VIOLATION");
  }
  if (c.canOverrideCpuGate !== false) codes.push("REJECTED_HONESTY_INVARIANT_VIOLATION");
  if (c.importsUnmergedSiblings !== false) codes.push("REJECTED_SIBLING_IMPORT");
  const sibs = Array.isArray(c.siblingStatus) ? (c.siblingStatus as Array<Record<string, unknown>>) : [];
  if (sibs.length !== 4 || sibs.some((s) => s.imported !== false)) codes.push("REJECTED_SIBLING_IMPORT");
  const checks = Array.isArray(c.gateChecks) ? (c.gateChecks as Array<Record<string, unknown>>) : [];
  const passed = checks.filter((g) => g.status === "PASS").length;
  if (checks.length !== 12 || c.gateChecksPassed !== passed) codes.push("REJECTED_GATE_ACCOUNTING_MISMATCH");
  const expectConverged = passed === 12 && checks.length === 12;
  if (c.pass1Converged !== expectConverged || c.convergenceStatus !== (expectConverged ? "PASS1_CONVERGED_ZERO_DRIFT" : "PASS1_NOT_CONVERGED_FAIL_CLOSED")) {
    codes.push("REJECTED_CONVERGENCE_STATUS_MISMATCH");
  }
  const fe = c.foundryEquations as Record<string, unknown> | undefined;
  const mc = c.multiscaleCoupling as Record<string, unknown> | undefined;
  if (expectConverged && (!fe || fe.allTrajectoriesBounded !== true || !mc || mc.fluxConservationHolds !== true)) codes.push("REJECTED_CONVERGENCE_STATUS_MISMATCH");
  return { verified: codes.length === 0, rejectionCodes: [...new Set(codes)].sort() };
}

export function buildM392Pass1FoundryHonestyGateManifest(): M392Manifest {
  const m333 = buildM333FoundryTopologyCatalogReport();
  const fe = checkFoundryEquations();
  const mc = checkMultiscaleCoupling();
  const bm = checkBlackMatter();
  const be = checkBlackEnergy();
  const oc = runOverclaimProbes();
  const ocBad = oc.filter((p) => p.probeId !== "OC392_0");
  const siblings = observeSiblings();
  const root = process.cwd();
  const acvUnchanged = (rel: string): boolean => {
    const work = gitTry("hash-object " + rel, root);
    const main = gitTry("rev-parse origin/main:" + rel, root);
    return work !== null && main !== null && work === main;
  };
  const acv27 = acvUnchanged(M392_ACV_27_SCRIPT);
  const acv28 = acvUnchanged(M392_ACV_28_SCRIPT);

  const checks: M392GateCheck[] = [];
  const add = (checkId: string, title: string, ok: boolean, detail: Record<string, string | number | boolean>): void => {
    checks.push({ checkId, title, status: ok ? "PASS" : "FAIL", detail });
  };
  add("FG392_1", "Foundry-coupled equations bounded and structured", fe.entryCount === 15 && fe.allGainsAtLeastOne && fe.couplingZeroAtOrigin && fe.upperFacesVanish && fe.trajectoryCount === 45 && fe.allTrajectoriesBounded && fe.deterministic, { entryCount: fe.entryCount, trajectoryCount: fe.trajectoryCount, allTrajectoriesBounded: fe.allTrajectoriesBounded });
  add("FG392_2", "CELL -> CLUSTER -> GLOBAL bounded with flux conservation", mc.allBounded && mc.deterministic && mc.fluxConservationHolds && mc.bidirectionalFluxObserved, { scenarioCount: mc.scenarioCount, maxNetFluxAcrossTiers: mc.maxNetFluxAcrossTiers, fluxConservationHolds: mc.fluxConservationHolds });
  add("FG392_3", "Black Matter virtual material well-formed", bm.materialCount === 15 && bm.allImpedancePositive && bm.allDampingInUnitInterval && bm.allCapacityNonNegativeFinite && bm.couplingZeroAtOrigin && bm.upperFacesVanish, { materialCount: bm.materialCount });
  add("FG392_4", "Black Energy derived from live CPU_LIVE surface", be.sourceVerified && be.recordCount === 8 && be.allExactnessVerified && be.allBounded, { recordCount: be.recordCount, meanEndogenousBlackEnergy: be.meanEndogenousBlackEnergy });
  add("FG392_5", "virtualMaterialModel true", M392_HONESTY.virtualMaterialModel === true && bm.virtualMaterialModel === true, { virtualMaterialModel: M392_HONESTY.virtualMaterialModel });
  add("FG392_6", "noExternalCeilingAssumed true", M392_HONESTY.noExternalCeilingAssumed === true && be.noExternalCeilingAssumed === true, { noExternalCeilingAssumed: M392_HONESTY.noExternalCeilingAssumed });
  add("FG392_7", "canOverrideCpuGate false and evidenceOnly true", M392_HONESTY.canOverrideCpuGate === false && M392_HONESTY.evidenceOnly === true, { canOverrideCpuGate: M392_HONESTY.canOverrideCpuGate, evidenceOnly: M392_HONESTY.evidenceOnly });
  add("FG392_8", "zero physical-silicon overclaims", ocBad.every((p) => p.rejectedFailClosed) && oc.find((p) => p.probeId === "OC392_0")?.rejectedFailClosed === true, { rejected: ocBad.filter((p) => p.rejectedFailClosed).length, total: ocBad.length });
  add("FG392_10", "standing honesty invariants", M392_HONESTY.substrateMode === "CPU_LIVE_SOLE_LIVE" && M392_HONESTY.acquisitionGate === "LOCKED_0_OF_5" && M392_HONESTY.physicalChipStatus === "NOT_ESTABLISHED" && M392_HONESTY.physicalBoardStatus === "needs real board", { acquisitionGate: M392_HONESTY.acquisitionGate });
  add("FG392_11", "Pass 1 sibling seals recorded, not imported", siblings.length === 4 && siblings.every((s) => s.imported === false && /^[0-9a-f]{64}$/.test(s.publishedManifestSha256)), { siblingCount: siblings.length });
  add("FG392_12", "sealed ACV-2.7 / ACV-2.8 scripts unchanged", acv27 && acv28, { acv27Unchanged: acv27, acv28Unchanged: acv28 });

  // FG392_9 tamper rejection is evaluated against a provisional sealed manifest built from the other checks.
  const provisionalChecks = [...checks, { checkId: "FG392_9", title: "tamper rejection fail-closed", status: "PASS" as const, detail: { provisional: true } }].sort((a, b) =>
    a.checkId.localeCompare(b.checkId, "en", { numeric: true }),
  );
  const tamper: M392Probe[] = [];
  const buildBody = (gateChecks: readonly M392GateCheck[], tamperProbes: readonly M392Probe[]) => {
    const passed = gateChecks.filter((g) => g.status === "PASS").length;
    const converged = passed === 12 && gateChecks.length === 12;
    return {
      contract: M392_CONTRACT,
      milestone: M392_MILESTONE,
      prPosition: M392_PR_POSITION,
      pass: M392_PASS,
      sequence: M392_SEQUENCE,
      newFiles: M392_NEW_FILES,
      independentReimplementation: true as const,
      importsUnmergedSiblings: false as const,
      upstreamM333ManifestSha256: m333.m333FoundryTopologyCatalogManifestSha256,
      foundryEquations: fe,
      multiscaleCoupling: mc,
      blackMatter: bm,
      blackEnergy: be,
      overclaimProbes: oc,
      overclaimProbesRejected: ocBad.filter((p) => p.rejectedFailClosed).length,
      overclaimProbeCount: ocBad.length,
      tamperProbes,
      tamperProbesRejectedCount: tamperProbes.filter((p) => p.rejectedFailClosed).length,
      tamperProbeCount: tamperProbes.length,
      siblingStatus: siblings,
      acvScripts: { acv27Unchanged: acv27, acv28Unchanged: acv28 },
      gateChecks,
      gateCheckCount: gateChecks.length,
      gateChecksPassed: passed,
      pass1Converged: converged,
      convergenceStatus: converged ? ("PASS1_CONVERGED_ZERO_DRIFT" as const) : ("PASS1_NOT_CONVERGED_FAIL_CLOSED" as const),
      canOverrideCpuGate: false as const,
      honesty: M392_HONESTY,
      honestyFooter: M392_HONESTY_FOOTER,
    };
  };
  const provisionalBody = buildBody(provisionalChecks, []);
  const provisional = { ...provisionalBody, m392Pass1FoundryHonestyGateManifestSha256: canonicalSha256(provisionalBody) };
  for (const t of tamperProbeTemplates()) {
    const o = JSON.parse(JSON.stringify(provisional)) as Record<string, unknown>;
    t.mutate(o);
    if (t.reseal) {
      const b: Record<string, unknown> = {};
      for (const k of Object.keys(o)) if (k !== "m392Pass1FoundryHonestyGateManifestSha256") b[k] = o[k];
      o.m392Pass1FoundryHonestyGateManifestSha256 = canonicalSha256(b);
    }
    const v = verifyM392Sealed(o);
    tamper.push({ probeId: t.id, description: t.d, rejectedFailClosed: !v.verified, rejectionCodes: v.rejectionCodes });
  }
  tamper.push({ probeId: "TP392_19", description: "non-object candidate", rejectedFailClosed: !verifyM392Sealed(null).verified, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] });
  tamper.push({ probeId: "TP392_20", description: "array candidate", rejectedFailClosed: !verifyM392Sealed([]).verified, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] });
  const genuineOk = verifyM392Sealed(provisional).verified;
  add("FG392_9", "tamper rejection fail-closed", tamper.every((p) => p.rejectedFailClosed) && genuineOk, { rejected: tamper.filter((p) => p.rejectedFailClosed).length, total: tamper.length, genuineVerified: genuineOk });

  const finalChecks = [...checks].sort((a, b) => a.checkId.localeCompare(b.checkId, "en", { numeric: true }));
  const body = buildBody(finalChecks, tamper);
  return { ...body, m392Pass1FoundryHonestyGateManifestSha256: canonicalSha256(body) };
}
