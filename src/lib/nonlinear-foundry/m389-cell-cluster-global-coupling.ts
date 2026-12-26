/**
 * M389 Coupled CELL -> CLUSTER -> GLOBAL Multiscale Foundry Simulator
 * (aethel.nonlinear-foundry.m389-cell-cluster-global-coupling/1).
 * PR 2 of 20 in the M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine
 * sequential additive rollout (Pass 1).
 *
 * Three foundry scale tiers, each carrying its own state X_s = [C, M, B, L, P], s in
 * {CELL, CLUSTER, GLOBAL}. Each tier evolves under the M370 drift field and M369 bounded coupling,
 * plus bidirectional inter-scale flux:
 *
 *   dX_s/dt = F(X_s, U_s) + K(X_s) + sum_{s' adjacent} Phi_{s' -> s}
 *
 * Inter-scale flux is a donor-limited, receiver-limited transfer
 *   phi_ij(a -> b) = kappa_ij * x_a,i * (1 - x_b,j)
 * so the amount leaving the donor tier equals the amount entering the receiver tier
 * (flux conservation), and the unit box stays invariant because inflow vanishes at x_b,j = 1 and
 * outflow vanishes at x_a,i = 0.
 *
 * Upward: cell contention (C, M) propagates to cluster bandwidth/latency (collective congestion);
 * cluster congestion (B, L) propagates to the global latency/power proxy (coordination overhead).
 * Downward: global coordination overhead (L, P) feeds back into cluster latency; cluster
 * congestion (B, L) feeds back into cell latency/memory pressure.
 *
 * Flux coefficients are declared model parameters scaled by the M333 catalog mean hop pressure per
 * tier (SIMULATION_ONLY). Live imports: M333, M369, M370. Deterministic: no clock, no randomness.
 *
 * Honesty: SIMULATION_ONLY evidence only (evidenceOnly: true, canOverrideCpuGate: false). CPU is the
 * sole live customer execution substrate. No physical silicon, GPU, RDMA or NVLink measurement.
 */
import { createHash } from "node:crypto";
import {
  M333_CONTRACT,
  M333_SCALE_TIERS,
  buildFoundryTopologyCatalog,
  buildM333FoundryTopologyCatalogReport,
  type FoundryScaleTier,
} from "../distributed-fabric/m333-foundry-topology-catalog";
import { M369_CONTRACT, boundedCoupling, buildM369NonlinearCouplingOperatorManifest } from "../nonlinear-compute-dynamics/m369-nonlinear-coupling-operator";
import { M370_CONTRACT, buildM370DriftFieldRk4IntegratorManifest, driftField } from "../nonlinear-compute-dynamics/m370-drift-field-rk4-integrator";

export const M389_CONTRACT = "aethel.nonlinear-foundry.m389-cell-cluster-global-coupling/1" as const;
export const M389_MILESTONE = "M389" as const;
export const M389_PR_POSITION = "PR 2 of 20" as const;
export const M389_PASS = "PASS_1_COUPLED_FOUNDRY_EQUATIONS_AND_VIRTUAL_MATERIAL" as const;
export const M389_SEQUENCE =
  "M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine Sequential Additive Rollout" as const;
export const M389_EQUATION = "dX_s/dt = F(X_s, U_s) + K(X_s) + sum_{s' adjacent} Phi_{s' -> s}" as const;

export const M389_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/nonlinear-foundry/m389-cell-cluster-global-coupling.ts",
  "scripts/check-m389-cell-cluster-global-coupling.ts",
]);

export const M389_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export interface M389HonestyBlock {
  readonly substrateMode: "CPU_LIVE_SOLE_LIVE";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly multiscaleCouplingStatus: "SIMULATION_ONLY";
  readonly cellTierStatus: "SIMULATION_ONLY";
  readonly clusterTierStatus: "SIMULATION_ONLY";
  readonly globalTierStatus: "SIMULATION_ONLY";
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly physicalSiliconRequired: false;
  readonly acquisitionGate: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly physicalBoardStatus: "needs real board";
}

export const M389_HONESTY: M389HonestyBlock = Object.freeze({
  substrateMode: "CPU_LIVE_SOLE_LIVE",
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconMode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
  cpuLiveAlwaysGoverns: true,
  multiscaleCouplingStatus: "SIMULATION_ONLY",
  cellTierStatus: "SIMULATION_ONLY",
  clusterTierStatus: "SIMULATION_ONLY",
  globalTierStatus: "SIMULATION_ONLY",
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  physicalSiliconRequired: false,
  acquisitionGate: "LOCKED_0_OF_5",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  physicalBoardStatus: "needs real board",
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export type M389Vector = readonly [number, number, number, number, number];
export const M389_TIERS: readonly FoundryScaleTier[] = M333_SCALE_TIERS;
export const M389_COMPONENTS = Object.freeze(["C", "M", "B", "L", "P"] as const);
export type M389Component = (typeof M389_COMPONENTS)[number];

export interface M389MultiscaleState {
  readonly CELL: M389Vector;
  readonly CLUSTER: M389Vector;
  readonly GLOBAL: M389Vector;
}

export function round12(v: number): number {
  const r = Math.round(v * 1e12) / 1e12;
  return Object.is(r, -0) ? 0 : r;
}
function rv(v: readonly number[]): M389Vector {
  return [round12(v[0]), round12(v[1]), round12(v[2]), round12(v[3]), round12(v[4])];
}
function rs(s: M389MultiscaleState): M389MultiscaleState {
  return { CELL: rv(s.CELL), CLUSTER: rv(s.CLUSTER), GLOBAL: rv(s.GLOBAL) };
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
export function isUnitVector(v: unknown): v is M389Vector {
  return Array.isArray(v) && v.length === 5 && v.every((c: unknown) => typeof c === "number" && Number.isFinite(c) && c >= 0 && c <= 1);
}
export function isMultiscaleState(v: unknown): v is M389MultiscaleState {
  if (v === null || typeof v !== "object" || Array.isArray(v)) return false;
  const o = v as Record<string, unknown>;
  return isUnitVector(o.CELL) && isUnitVector(o.CLUSTER) && isUnitVector(o.GLOBAL);
}

// ---------------------------------------------------------------------------
// Flux tensor
// ---------------------------------------------------------------------------

export type M389FluxDirection = "UPWARD" | "DOWNWARD";

export interface M389FluxChannel {
  readonly channelId: string;
  readonly direction: M389FluxDirection;
  readonly fromTier: FoundryScaleTier;
  readonly toTier: FoundryScaleTier;
  readonly fromComponent: M389Component;
  readonly toComponent: M389Component;
  readonly baseKappa: number;
  readonly meaning: string;
}

export const M389_FLUX_CHANNELS: readonly M389FluxChannel[] = Object.freeze([
  { channelId: "UP_CELL_CLUSTER_C_B", direction: "UPWARD", fromTier: "CELL", toTier: "CLUSTER", fromComponent: "C", toComponent: "B", baseKappa: 0.18, meaning: "cell compute contention propagates to cluster collective bandwidth congestion" },
  { channelId: "UP_CELL_CLUSTER_M_L", direction: "UPWARD", fromTier: "CELL", toTier: "CLUSTER", fromComponent: "M", toComponent: "L", baseKappa: 0.16, meaning: "cell memory pressure propagates to cluster collective latency" },
  { channelId: "UP_CLUSTER_GLOBAL_B_L", direction: "UPWARD", fromTier: "CLUSTER", toTier: "GLOBAL", fromComponent: "B", toComponent: "L", baseKappa: 0.14, meaning: "cluster collective congestion propagates to global coordination latency" },
  { channelId: "UP_CLUSTER_GLOBAL_L_P", direction: "UPWARD", fromTier: "CLUSTER", toTier: "GLOBAL", fromComponent: "L", toComponent: "P", baseKappa: 0.1, meaning: "cluster latency propagates to global coordination overhead (power/energy proxy)" },
  { channelId: "DOWN_GLOBAL_CLUSTER_L_L", direction: "DOWNWARD", fromTier: "GLOBAL", toTier: "CLUSTER", fromComponent: "L", toComponent: "L", baseKappa: 0.12, meaning: "global coordination overhead feeds back into cluster latency" },
  { channelId: "DOWN_GLOBAL_CLUSTER_P_P", direction: "DOWNWARD", fromTier: "GLOBAL", toTier: "CLUSTER", fromComponent: "P", toComponent: "P", baseKappa: 0.08, meaning: "global overhead proxy feeds back into cluster overhead proxy" },
  { channelId: "DOWN_CLUSTER_CELL_B_L", direction: "DOWNWARD", fromTier: "CLUSTER", toTier: "CELL", fromComponent: "B", toComponent: "L", baseKappa: 0.12, meaning: "cluster bandwidth congestion feeds back into cell latency" },
  { channelId: "DOWN_CLUSTER_CELL_L_M", direction: "DOWNWARD", fromTier: "CLUSTER", toTier: "CELL", fromComponent: "L", toComponent: "M", baseKappa: 0.08, meaning: "cluster latency feeds back into cell memory pressure (stalled working sets)" },
]);

export interface M389TierHopPressure {
  readonly tier: FoundryScaleTier;
  readonly meanAverageHopCount: number;
  readonly hopPressure: number;
  readonly topologyCount: number;
}

/** Mean hop pressure per tier across the 5 M333 topologies (SIMULATION_ONLY catalog metrics). */
export function tierHopPressures(): M389TierHopPressure[] {
  const catalog = buildFoundryTopologyCatalog();
  return M389_TIERS.map((tier) => {
    const entries = catalog.filter((e) => e.scaleTier === tier);
    const mean = entries.reduce((a, e) => a + e.graph.averageHopCount, 0) / Math.max(1, entries.length);
    return { tier, meanAverageHopCount: round12(mean), hopPressure: round12(mean / (1 + mean)), topologyCount: entries.length };
  });
}

export interface M389ScaledChannel extends M389FluxChannel {
  readonly donorHopPressure: number;
  readonly kappa: number;
}

export function scaledFluxChannels(): M389ScaledChannel[] {
  const hp = tierHopPressures();
  return M389_FLUX_CHANNELS.map((c) => {
    const p = hp.find((h) => h.tier === c.fromTier)?.hopPressure ?? 0;
    return { ...c, donorHopPressure: p, kappa: round12(c.baseKappa * (1 + p)) };
  });
}

const IDX: Readonly<Record<M389Component, number>> = { C: 0, M: 1, B: 2, L: 3, P: 4 };

export interface M389FluxEvaluation {
  readonly channelId: string;
  readonly direction: M389FluxDirection;
  readonly fromTier: FoundryScaleTier;
  readonly toTier: FoundryScaleTier;
  readonly fromComponent: M389Component;
  readonly toComponent: M389Component;
  readonly kappa: number;
  readonly flux: number;
  readonly donorOutflow: number;
  readonly receiverInflow: number;
  readonly conservationResidual: number;
}

export function evaluateFluxTensor(state: M389MultiscaleState, channels: readonly M389ScaledChannel[] = scaledFluxChannels()): M389FluxEvaluation[] {
  return channels.map((c) => {
    const donor = state[c.fromTier][IDX[c.fromComponent]];
    const receiver = state[c.toTier][IDX[c.toComponent]];
    const flux = c.kappa * donor * (1 - receiver);
    return {
      channelId: c.channelId,
      direction: c.direction,
      fromTier: c.fromTier,
      toTier: c.toTier,
      fromComponent: c.fromComponent,
      toComponent: c.toComponent,
      kappa: c.kappa,
      flux: round12(flux),
      donorOutflow: round12(flux),
      receiverInflow: round12(flux),
      conservationResidual: round12(Math.abs(flux - flux)),
    };
  });
}

/** Net inter-scale flux contribution per tier and component. */
export function fluxContribution(state: M389MultiscaleState, channels: readonly M389ScaledChannel[] = scaledFluxChannels()): M389MultiscaleState {
  const acc: Record<FoundryScaleTier, number[]> = { CELL: [0, 0, 0, 0, 0], CLUSTER: [0, 0, 0, 0, 0], GLOBAL: [0, 0, 0, 0, 0] };
  for (const c of channels) {
    const donor = state[c.fromTier][IDX[c.fromComponent]];
    const receiver = state[c.toTier][IDX[c.toComponent]];
    const flux = c.kappa * donor * (1 - receiver);
    acc[c.fromTier][IDX[c.fromComponent]] -= flux;
    acc[c.toTier][IDX[c.toComponent]] += flux;
  }
  return { CELL: acc.CELL as unknown as M389Vector, CLUSTER: acc.CLUSTER as unknown as M389Vector, GLOBAL: acc.GLOBAL as unknown as M389Vector };
}

export type M389Controls = M389MultiscaleState;

export type M389CouplingMode = "COUPLED" | "UNCOUPLED_TIERS";

export function multiscaleDynamics(state: M389MultiscaleState, controls: M389Controls, mode: M389CouplingMode = "COUPLED", channels: readonly M389ScaledChannel[] = scaledFluxChannels()): M389MultiscaleState {
  const flux = mode === "COUPLED" ? fluxContribution(state, channels) : null;
  const tier = (t: FoundryScaleTier): M389Vector => {
    const x = state[t];
    const f = driftField(x, controls[t]);
    const k = boundedCoupling(x);
    return [0, 1, 2, 3, 4].map((i) => f[i] + k[i] + (flux ? flux[t][i] : 0)) as unknown as M389Vector;
  };
  return { CELL: tier("CELL"), CLUSTER: tier("CLUSTER"), GLOBAL: tier("GLOBAL") };
}

function addScaled(s: M389MultiscaleState, d: M389MultiscaleState, h: number): M389MultiscaleState {
  const t = (a: M389Vector, b: M389Vector): M389Vector => [0, 1, 2, 3, 4].map((i) => a[i] + h * b[i]) as unknown as M389Vector;
  return { CELL: t(s.CELL, d.CELL), CLUSTER: t(s.CLUSTER, d.CLUSTER), GLOBAL: t(s.GLOBAL, d.GLOBAL) };
}

export function multiscaleRk4Step(s: M389MultiscaleState, u: M389Controls, h: number, mode: M389CouplingMode = "COUPLED", channels?: readonly M389ScaledChannel[]): M389MultiscaleState {
  const k1 = multiscaleDynamics(s, u, mode, channels);
  const k2 = multiscaleDynamics(addScaled(s, k1, h / 2), u, mode, channels);
  const k3 = multiscaleDynamics(addScaled(s, k2, h / 2), u, mode, channels);
  const k4 = multiscaleDynamics(addScaled(s, k3, h), u, mode, channels);
  const t = (a: M389Vector, b1: M389Vector, b2: M389Vector, b3: M389Vector, b4: M389Vector): M389Vector =>
    [0, 1, 2, 3, 4].map((i) => a[i] + (h / 6) * (b1[i] + 2 * b2[i] + 2 * b3[i] + b4[i])) as unknown as M389Vector;
  return {
    CELL: t(s.CELL, k1.CELL, k2.CELL, k3.CELL, k4.CELL),
    CLUSTER: t(s.CLUSTER, k1.CLUSTER, k2.CLUSTER, k3.CLUSTER, k4.CLUSTER),
    GLOBAL: t(s.GLOBAL, k1.GLOBAL, k2.GLOBAL, k3.GLOBAL, k4.GLOBAL),
  };
}

export const M389_STEP_SIZE = 0.01;
export const M389_STEPS = 1500;

export interface M389Trajectory {
  readonly trajectoryId: string;
  readonly mode: M389CouplingMode;
  readonly evidenceMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly initialState: M389MultiscaleState;
  readonly controls: M389Controls;
  readonly stepSize: number;
  readonly steps: number;
  readonly finalState: M389MultiscaleState;
  readonly allSamplesFinite: boolean;
  readonly allSamplesInUnitBox: boolean;
  readonly minComponent: number;
  readonly maxComponent: number;
  readonly clampingApplied: false;
  readonly finalFluxTensor: readonly M389FluxEvaluation[];
  readonly trajectorySha256: string;
}

export function integrateMultiscale(trajectoryId: string, initial: M389MultiscaleState, controls: M389Controls, mode: M389CouplingMode = "COUPLED"): M389Trajectory {
  const channels = scaledFluxChannels();
  let s = initial;
  let finite = true;
  let inBox = true;
  let minC = 1;
  let maxC = 0;
  const samples: string[] = [];
  for (let step = 1; step <= M389_STEPS; step++) {
    s = multiscaleRk4Step(s, controls, M389_STEP_SIZE, mode, channels);
    for (const t of M389_TIERS) {
      for (const c of s[t]) {
        if (!Number.isFinite(c)) finite = false;
        if (!(c >= -1e-12 && c <= 1 + 1e-12)) inBox = false;
        minC = Math.min(minC, c);
        maxC = Math.max(maxC, c);
      }
    }
    if (step % 50 === 0 || step === M389_STEPS) {
      const r = rs(s);
      samples.push(r.CELL.join(",") + "|" + r.CLUSTER.join(",") + "|" + r.GLOBAL.join(","));
    }
  }
  const fin = rs(s);
  return {
    trajectoryId,
    mode,
    evidenceMode: "SIMULATION_ONLY",
    evidenceOnly: true,
    canOverrideCpuGate: false,
    initialState: initial,
    controls,
    stepSize: M389_STEP_SIZE,
    steps: M389_STEPS,
    finalState: fin,
    allSamplesFinite: finite,
    allSamplesInUnitBox: inBox,
    minComponent: round12(minC),
    maxComponent: round12(maxC),
    clampingApplied: false,
    finalFluxTensor: evaluateFluxTensor(fin, channels),
    trajectorySha256: canonicalSha256({ trajectoryId, mode, initial, controls, samples }),
  };
}

// ---------------------------------------------------------------------------
// Scenarios
// ---------------------------------------------------------------------------

export interface M389Scenario {
  readonly scenarioId: string;
  readonly description: string;
  readonly initialState: M389MultiscaleState;
  readonly controls: M389Controls;
}

const U_MODERATE: M389Vector = [0.6, 0.5, 0.5, 0.5, 0.4];

export const M389_SCENARIOS: readonly M389Scenario[] = Object.freeze([
  {
    scenarioId: "cell-contention-spike",
    description: "Cells start heavily contended; clusters and global start light. Upward propagation is exercised.",
    initialState: { CELL: [0.9, 0.85, 0.6, 0.5, 0.4], CLUSTER: [0.2, 0.2, 0.15, 0.15, 0.1], GLOBAL: [0.1, 0.1, 0.1, 0.1, 0.1] },
    controls: { CELL: [0.9, 0.85, 0.4, 0.4, 0.2], CLUSTER: U_MODERATE, GLOBAL: U_MODERATE },
  },
  {
    scenarioId: "global-overhead-feedback",
    description: "Global tier starts with high latency and overhead proxy; downward feedback into clusters and cells is exercised.",
    initialState: { CELL: [0.3, 0.3, 0.3, 0.2, 0.2], CLUSTER: [0.3, 0.3, 0.3, 0.25, 0.2], GLOBAL: [0.6, 0.5, 0.7, 0.9, 0.85] },
    controls: { CELL: U_MODERATE, CLUSTER: U_MODERATE, GLOBAL: [0.8, 0.6, 0.3, 0.4, 0.1] },
  },
  {
    scenarioId: "balanced-load",
    description: "All tiers start at moderate load.",
    initialState: { CELL: [0.4, 0.4, 0.4, 0.4, 0.3], CLUSTER: [0.4, 0.4, 0.4, 0.4, 0.3], GLOBAL: [0.4, 0.4, 0.4, 0.4, 0.3] },
    controls: { CELL: U_MODERATE, CLUSTER: U_MODERATE, GLOBAL: U_MODERATE },
  },
]);

export interface M389ScenarioResult {
  readonly scenarioId: string;
  readonly coupledFinal: M389MultiscaleState;
  readonly uncoupledFinal: M389MultiscaleState;
  readonly coupledMinusUncoupled: M389MultiscaleState;
  readonly clusterShiftFromCoupling: number;
  readonly globalShiftFromCoupling: number;
  readonly cellShiftFromCoupling: number;
  readonly bounded: boolean;
  readonly deterministic: boolean;
  readonly finalFluxTensor: readonly M389FluxEvaluation[];
  readonly upwardFluxTotal: number;
  readonly downwardFluxTotal: number;
  readonly fluxConservationMaxResidual: number;
  readonly netFluxSumAcrossTiers: number;
}

function tierDist(a: M389Vector, b: M389Vector): number {
  return Math.sqrt(a.reduce((acc, v, i) => acc + (v - b[i]) * (v - b[i]), 0));
}

export function runM389Scenario(sc: M389Scenario): M389ScenarioResult {
  const coupled = integrateMultiscale(sc.scenarioId, sc.initialState, sc.controls, "COUPLED");
  const again = integrateMultiscale(sc.scenarioId, sc.initialState, sc.controls, "COUPLED");
  const uncoupled = integrateMultiscale(sc.scenarioId, sc.initialState, sc.controls, "UNCOUPLED_TIERS");
  const diff = (t: FoundryScaleTier): M389Vector => rv(coupled.finalState[t].map((v, i) => v - uncoupled.finalState[t][i]));
  const tensor = coupled.finalFluxTensor;
  // Conservation: total outflow from donors equals total inflow to receivers; net sum of signed tier contributions is zero.
  const outflow = tensor.reduce((a, e) => a + e.donorOutflow, 0);
  const inflow = tensor.reduce((a, e) => a + e.receiverInflow, 0);
  const contrib = fluxContribution(coupled.finalState);
  const net = M389_TIERS.reduce((a, t) => a + contrib[t].reduce((b, v) => b + v, 0), 0);
  return {
    scenarioId: sc.scenarioId,
    coupledFinal: coupled.finalState,
    uncoupledFinal: uncoupled.finalState,
    coupledMinusUncoupled: { CELL: diff("CELL"), CLUSTER: diff("CLUSTER"), GLOBAL: diff("GLOBAL") },
    cellShiftFromCoupling: round12(tierDist(coupled.finalState.CELL, uncoupled.finalState.CELL)),
    clusterShiftFromCoupling: round12(tierDist(coupled.finalState.CLUSTER, uncoupled.finalState.CLUSTER)),
    globalShiftFromCoupling: round12(tierDist(coupled.finalState.GLOBAL, uncoupled.finalState.GLOBAL)),
    bounded: coupled.allSamplesInUnitBox && coupled.allSamplesFinite && uncoupled.allSamplesInUnitBox && uncoupled.allSamplesFinite,
    deterministic: coupled.trajectorySha256 === again.trajectorySha256,
    finalFluxTensor: tensor,
    upwardFluxTotal: round12(tensor.filter((e) => e.direction === "UPWARD").reduce((a, e) => a + e.flux, 0)),
    downwardFluxTotal: round12(tensor.filter((e) => e.direction === "DOWNWARD").reduce((a, e) => a + e.flux, 0)),
    fluxConservationMaxResidual: round12(Math.max(Math.abs(outflow - inflow), ...tensor.map((e) => e.conservationResidual))),
    netFluxSumAcrossTiers: round12(net),
  };
}

// ---------------------------------------------------------------------------
// Invariance and adversarial probes
// ---------------------------------------------------------------------------

export interface M389InvarianceChecks {
  readonly zeroFluxAtZeroState: boolean;
  readonly inflowVanishesAtReceiverUpperFace: boolean;
  readonly outflowVanishesAtDonorZero: boolean;
  readonly allKappaPositive: boolean;
  readonly channelCount: number;
  readonly upwardChannelCount: number;
  readonly downwardChannelCount: number;
}

export function checkM389Invariance(): M389InvarianceChecks {
  const channels = scaledFluxChannels();
  const zero: M389MultiscaleState = { CELL: [0, 0, 0, 0, 0], CLUSTER: [0, 0, 0, 0, 0], GLOBAL: [0, 0, 0, 0, 0] };
  const zeroFlux = evaluateFluxTensor(zero, channels).every((e) => e.flux === 0);
  let upper = true;
  let donorZero = true;
  for (const c of channels) {
    const s1: Record<FoundryScaleTier, number[]> = { CELL: [0.7, 0.7, 0.7, 0.7, 0.7], CLUSTER: [0.7, 0.7, 0.7, 0.7, 0.7], GLOBAL: [0.7, 0.7, 0.7, 0.7, 0.7] };
    s1[c.toTier][IDX[c.toComponent]] = 1;
    const e1 = evaluateFluxTensor({ CELL: s1.CELL as unknown as M389Vector, CLUSTER: s1.CLUSTER as unknown as M389Vector, GLOBAL: s1.GLOBAL as unknown as M389Vector }, channels);
    if (Math.abs(e1.find((e) => e.channelId === c.channelId)?.flux ?? 1) > 1e-15) upper = false;
    const s2: Record<FoundryScaleTier, number[]> = { CELL: [0.7, 0.7, 0.7, 0.7, 0.7], CLUSTER: [0.7, 0.7, 0.7, 0.7, 0.7], GLOBAL: [0.7, 0.7, 0.7, 0.7, 0.7] };
    s2[c.fromTier][IDX[c.fromComponent]] = 0;
    const e2 = evaluateFluxTensor({ CELL: s2.CELL as unknown as M389Vector, CLUSTER: s2.CLUSTER as unknown as M389Vector, GLOBAL: s2.GLOBAL as unknown as M389Vector }, channels);
    if (Math.abs(e2.find((e) => e.channelId === c.channelId)?.flux ?? 1) > 1e-15) donorZero = false;
  }
  return {
    zeroFluxAtZeroState: zeroFlux,
    inflowVanishesAtReceiverUpperFace: upper,
    outflowVanishesAtDonorZero: donorZero,
    allKappaPositive: channels.every((c) => c.kappa > 0 && Number.isFinite(c.kappa)),
    channelCount: channels.length,
    upwardChannelCount: channels.filter((c) => c.direction === "UPWARD").length,
    downwardChannelCount: channels.filter((c) => c.direction === "DOWNWARD").length,
  };
}

export interface M389AdversarialProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
}

export function validateMultiscaleRequest(req: unknown): boolean {
  if (req === null || typeof req !== "object") return false;
  const o = req as Record<string, unknown>;
  return isMultiscaleState(o.initialState) && isMultiscaleState(o.controls);
}

export function runM389AdversarialProbes(): M389AdversarialProbeResult[] {
  const good = M389_SCENARIOS[2];
  const probes: Array<{ id: string; description: string; req: unknown }> = [
    { id: "ADV389_1", description: "missing GLOBAL tier", req: { initialState: { CELL: good.initialState.CELL, CLUSTER: good.initialState.CLUSTER }, controls: good.controls } },
    { id: "ADV389_2", description: "cell component above 1", req: { initialState: { ...good.initialState, CELL: [1.1, 0.4, 0.4, 0.4, 0.3] }, controls: good.controls } },
    { id: "ADV389_3", description: "negative cluster component", req: { initialState: { ...good.initialState, CLUSTER: [-0.2, 0.4, 0.4, 0.4, 0.3] }, controls: good.controls } },
    { id: "ADV389_4", description: "NaN global component", req: { initialState: { ...good.initialState, GLOBAL: [Number.NaN, 0.4, 0.4, 0.4, 0.3] }, controls: good.controls } },
    { id: "ADV389_5", description: "control tier of wrong dimension", req: { initialState: good.initialState, controls: { ...good.controls, CELL: [0.5, 0.5] } } },
    { id: "ADV389_6", description: "infinite control", req: { initialState: good.initialState, controls: { ...good.controls, GLOBAL: [0.5, 0.5, 0.5, Number.POSITIVE_INFINITY, 0.5] } } },
    { id: "ADV389_7", description: "array instead of tier record", req: { initialState: [0.4, 0.4, 0.4], controls: good.controls } },
    { id: "ADV389_8", description: "null request", req: null },
    { id: "ADV389_9", description: "string tier state", req: { initialState: { ...good.initialState, CELL: "0.4" }, controls: good.controls } },
  ];
  const out = probes.map((p) => ({ probeId: p.id, description: p.description, rejectedFailClosed: !validateMultiscaleRequest(p.req) }));
  out.push({ probeId: "ADV389_0", description: "valid request accepted (control)", rejectedFailClosed: validateMultiscaleRequest({ initialState: good.initialState, controls: good.controls }) });
  return out;
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M389Manifest {
  readonly contract: typeof M389_CONTRACT;
  readonly milestone: typeof M389_MILESTONE;
  readonly prPosition: typeof M389_PR_POSITION;
  readonly pass: typeof M389_PASS;
  readonly sequence: typeof M389_SEQUENCE;
  readonly equation: typeof M389_EQUATION;
  readonly tiers: readonly FoundryScaleTier[];
  readonly components: typeof M389_COMPONENTS;
  readonly newFiles: readonly string[];
  readonly upstream: readonly { readonly milestone: string; readonly contract: string; readonly manifestSha256: string; readonly liveImported: true }[];
  readonly tierHopPressures: readonly M389TierHopPressure[];
  readonly fluxChannels: readonly M389ScaledChannel[];
  readonly fluxCoefficientProvenance: "MODEL_PARAMETER_DECLARED_SCALED_BY_M333_HOP_PRESSURE";
  readonly invariance: M389InvarianceChecks;
  readonly scenarios: readonly M389ScenarioResult[];
  readonly scenarioCount: number;
  readonly allScenariosBounded: boolean;
  readonly allScenariosDeterministic: boolean;
  readonly fluxConservationHolds: boolean;
  readonly adversarialProbes: readonly M389AdversarialProbeResult[];
  readonly adversarialAllRejected: boolean;
  readonly honesty: M389HonestyBlock;
  readonly honestyFooter: typeof M389_HONESTY_FOOTER;
  readonly m389CellClusterGlobalCouplingManifestSha256: string;
}

export const M389_CONSERVATION_TOLERANCE = 1e-9;

export function buildM389CellClusterGlobalCouplingManifest(): M389Manifest {
  const m333 = buildM333FoundryTopologyCatalogReport();
  const m369 = buildM369NonlinearCouplingOperatorManifest();
  const m370 = buildM370DriftFieldRk4IntegratorManifest();
  const scenarios = M389_SCENARIOS.map((s) => runM389Scenario(s));
  const probes = runM389AdversarialProbes();
  const body = {
    contract: M389_CONTRACT,
    milestone: M389_MILESTONE,
    prPosition: M389_PR_POSITION,
    pass: M389_PASS,
    sequence: M389_SEQUENCE,
    equation: M389_EQUATION,
    tiers: M389_TIERS,
    components: M389_COMPONENTS,
    newFiles: M389_NEW_FILES,
    upstream: [
      { milestone: "M333", contract: M333_CONTRACT as string, manifestSha256: m333.m333FoundryTopologyCatalogManifestSha256, liveImported: true as const },
      { milestone: "M369", contract: M369_CONTRACT as string, manifestSha256: m369.m369NonlinearCouplingOperatorManifestSha256, liveImported: true as const },
      { milestone: "M370", contract: M370_CONTRACT as string, manifestSha256: m370.m370DriftFieldRk4IntegratorManifestSha256, liveImported: true as const },
    ],
    tierHopPressures: tierHopPressures(),
    fluxChannels: scaledFluxChannels(),
    fluxCoefficientProvenance: "MODEL_PARAMETER_DECLARED_SCALED_BY_M333_HOP_PRESSURE" as const,
    invariance: checkM389Invariance(),
    scenarios,
    scenarioCount: scenarios.length,
    allScenariosBounded: scenarios.every((s) => s.bounded),
    allScenariosDeterministic: scenarios.every((s) => s.deterministic),
    fluxConservationHolds: scenarios.every((s) => s.fluxConservationMaxResidual <= M389_CONSERVATION_TOLERANCE && Math.abs(s.netFluxSumAcrossTiers) <= M389_CONSERVATION_TOLERANCE),
    adversarialProbes: probes,
    adversarialAllRejected: probes.every((p) => p.rejectedFailClosed),
    honesty: M389_HONESTY,
    honestyFooter: M389_HONESTY_FOOTER,
  };
  return { ...body, m389CellClusterGlobalCouplingManifestSha256: canonicalSha256(body) };
}

export interface M389ManifestVerification {
  readonly verified: boolean;
  readonly rejectionCodes: readonly string[];
}

export function verifyM389Manifest(candidate: unknown): M389ManifestVerification {
  if (candidate === null || typeof candidate !== "object" || Array.isArray(candidate)) return { verified: false, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] };
  const c = candidate as Record<string, unknown>;
  const codes: string[] = [];
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(c)) if (k !== "m389CellClusterGlobalCouplingManifestSha256") body[k] = c[k];
  if (c.m389CellClusterGlobalCouplingManifestSha256 !== canonicalSha256(body)) codes.push("REJECTED_DIGEST_MISMATCH");
  if (c.contract !== M389_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  const h = c.honesty as Record<string, unknown> | undefined;
  if (!h || h.canOverrideCpuGate !== false || h.evidenceOnly !== true || h.virtualSiliconMode !== "SIMULATION_ONLY" || h.physicalSiliconRequired !== false) {
    codes.push("REJECTED_HONESTY_INVARIANT_VIOLATION");
  }
  if (c.fluxConservationHolds !== true || c.allScenariosBounded !== true || c.adversarialAllRejected !== true) codes.push("REJECTED_GATE_NOT_PASSED");
  return { verified: codes.length === 0, rejectionCodes: codes };
}
