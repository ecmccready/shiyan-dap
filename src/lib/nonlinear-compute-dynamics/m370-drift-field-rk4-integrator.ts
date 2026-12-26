/**
 * M370 Linear + Control Drift Field F(X, U) & Deterministic Fixed-Step RK4 Integrator
 * (aethel.nonlinear-compute-dynamics.m370-drift-field-rk4-integrator/1).
 * PR 3 of 20 in the M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine
 * sequential additive rollout.
 *
 * Integrates the multiscale virtual chip dynamics
 *
 *   dX/dt = F(X, U) + K(X),    X = [C, M, B, L, P],    U = [uParallelism, uBatching, uPlacement,
 *                                                            uPrefetch, uThrottle]
 *
 * with a deterministic fixed-step classical Runge-Kutta (RK4) integrator.
 *
 * Drift field (linear relaxation toward a control-dependent drive, with logistic inflow):
 *   F_i(X, U) = -decay_i * x_i + inflow_i(U) * (1 - x_i)
 *
 * Nonlinear coupling (Schwarzschild-inspired, structural analogy only):
 *   Kcore_i(X) = alpha_i * x_i^2 + sum_{j != i} beta_ij * x_i * x_j
 *   K_i(X)     = (1 - x_i) * Kcore_i(X)
 *
 * Because inflow_i >= 0 and decay_i > 0, and K_i vanishes on the x_i = 0 and x_i = 1 faces,
 * the unit box [0, 1]^5 is invariant for the continuous dynamics. The integrator never clamps;
 * boundedness is checked, not enforced.
 *
 * Value objective (model proxy, SIMULATION_ONLY):
 *   Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)
 * computed as time integrals along the simulated trajectory. It is a model quantity, not a
 * measurement, and no customer savings are claimed.
 *
 * All trajectories are SIMULATION_ONLY evidence (evidenceOnly: true, canOverrideCpuGate: false).
 * Coefficients are declared model parameters, not fitted to measurements.
 *
 * Self-contained: imports only node:crypto (no dependency on unmerged sibling PRs).
 * Deterministic: no clock, no randomness.
 */
import { createHash } from "node:crypto";

export const M370_CONTRACT = "aethel.nonlinear-compute-dynamics.m370-drift-field-rk4-integrator/1" as const;
export const M370_MILESTONE = "M370" as const;
export const M370_PR_POSITION = "PR 3 of 20" as const;
export const M370_SEQUENCE =
  "M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine Sequential Additive Rollout" as const;
export const M370_DYNAMICS_EQUATION = "dX/dt = F(X, U) + K(X)" as const;
export const M370_VALUE_DEFINITION =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;
export const M370_COEFFICIENT_PROVENANCE = "MODEL_PARAMETER_DECLARED_NOT_FITTED" as const;

export const M370_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/nonlinear-compute-dynamics/m370-drift-field-rk4-integrator.ts",
  "scripts/check-m370-drift-field-rk4-integrator.ts",
]);

export const M370_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export interface M370HonestyBlock {
  readonly substrateMode: "CPU_LIVE_SOLE_LIVE";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGate: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly physicalBoardStatus: "needs real board";
  readonly autoMergeAllowed: false;
  readonly autoBillingAllowed: false;
}

export const M370_HONESTY: M370HonestyBlock = Object.freeze({
  substrateMode: "CPU_LIVE_SOLE_LIVE",
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconMode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
  cpuLiveAlwaysGoverns: true,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGate: "LOCKED_0_OF_5",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  physicalBoardStatus: "needs real board",
  autoMergeAllowed: false,
  autoBillingAllowed: false,
});

// ---------------------------------------------------------------------------
// Vectors and parameters
// ---------------------------------------------------------------------------

export type M370StateComponent = "C" | "M" | "B" | "L" | "P";
export type M370ControlComponent = "uParallelism" | "uBatching" | "uPlacement" | "uPrefetch" | "uThrottle";
export const M370_STATE_COMPONENTS: readonly M370StateComponent[] = Object.freeze(["C", "M", "B", "L", "P"]);
export const M370_CONTROL_COMPONENTS: readonly M370ControlComponent[] = Object.freeze([
  "uParallelism",
  "uBatching",
  "uPlacement",
  "uPrefetch",
  "uThrottle",
]);
export const M370_DIMENSION = 5 as const;
export type M370Vector = readonly [number, number, number, number, number];

export interface M370Parameters {
  readonly provenance: typeof M370_COEFFICIENT_PROVENANCE;
  readonly decay: M370Vector;
  readonly inflowBase: M370Vector;
  /** Inflow gain per component for its primary control. */
  readonly inflowGain: M370Vector;
  /** Latency relief from placement quality (subtracted from latency inflow, floored at 0). */
  readonly placementRelief: number;
  /** Bandwidth relief from prefetch efficiency is not modeled; prefetch adds a small bandwidth inflow. */
  readonly selfContentionAlpha: M370Vector;
  readonly crossScaleBeta: readonly M370Vector[];
}

export const M370_PARAMETERS: M370Parameters = Object.freeze({
  provenance: M370_COEFFICIENT_PROVENANCE,
  decay: Object.freeze([1.2, 1.1, 1.0, 0.9, 1.0] as const),
  inflowBase: Object.freeze([0.25, 0.2, 0.18, 0.3, 0.15] as const),
  inflowGain: Object.freeze([0.9, 0.8, 0.7, 0.5, 0.6] as const),
  placementRelief: 0.25,
  selfContentionAlpha: Object.freeze([0.3, 0.35, 0.4, 0.45, 0.25] as const),
  crossScaleBeta: Object.freeze([
    Object.freeze([0, 0.1, 0.12, 0.05, 0.04] as const),
    Object.freeze([0.12, 0, 0.15, 0.06, 0.05] as const),
    Object.freeze([0.14, 0.16, 0, 0.08, 0.05] as const),
    Object.freeze([0.18, 0.2, 0.3, 0, 0.06] as const),
    Object.freeze([0.1, 0.1, 0.12, 0.08, 0] as const),
  ]),
});

export const M370_ROUND_DECIMALS = 12;
export function roundModel(v: number): number {
  const f = 10 ** M370_ROUND_DECIMALS;
  const r = Math.round(v * f) / f;
  return Object.is(r, -0) ? 0 : r;
}
function roundVector(v: readonly number[]): M370Vector {
  return [roundModel(v[0]), roundModel(v[1]), roundModel(v[2]), roundModel(v[3]), roundModel(v[4])];
}

export function isUnitVector(v: unknown): v is M370Vector {
  return (
    Array.isArray(v) &&
    v.length === M370_DIMENSION &&
    v.every((c: unknown) => typeof c === "number" && Number.isFinite(c) && c >= 0 && c <= 1)
  );
}

// ---------------------------------------------------------------------------
// Fields
// ---------------------------------------------------------------------------

/** Control-dependent inflow per component. Primary controls: C<-uParallelism, M<-uBatching, B<-uPrefetch, L<-uParallelism relieved by uPlacement, P<-uParallelism relieved by uThrottle. */
export function inflow(u: M370Vector, p: M370Parameters = M370_PARAMETERS): M370Vector {
  const [uPar, uBatch, , uPref, uThr] = u;
  const uPlace = u[2];
  const c = p.inflowBase[0] + p.inflowGain[0] * uPar;
  const m = p.inflowBase[1] + p.inflowGain[1] * uBatch;
  const b = p.inflowBase[2] + p.inflowGain[2] * uPref;
  const l = Math.max(0, p.inflowBase[3] + p.inflowGain[3] * uPar - p.placementRelief * uPlace);
  const pw = Math.max(0, p.inflowBase[4] + p.inflowGain[4] * uPar * (1 - 0.5 * uThr));
  return [c, m, b, l, pw];
}

export function driftField(x: M370Vector, u: M370Vector, p: M370Parameters = M370_PARAMETERS): M370Vector {
  const inf = inflow(u, p);
  return [0, 1, 2, 3, 4].map((i) => -p.decay[i] * x[i] + inf[i] * (1 - x[i])) as unknown as M370Vector;
}

export function coreCoupling(x: M370Vector, p: M370Parameters = M370_PARAMETERS): M370Vector {
  const out: number[] = [];
  for (let i = 0; i < M370_DIMENSION; i++) {
    let s = p.selfContentionAlpha[i] * x[i] * x[i];
    for (let j = 0; j < M370_DIMENSION; j++) if (j !== i) s += p.crossScaleBeta[i][j] * x[i] * x[j];
    out.push(s);
  }
  return out as unknown as M370Vector;
}

export function coupling(x: M370Vector, p: M370Parameters = M370_PARAMETERS): M370Vector {
  const core = coreCoupling(x, p);
  return [0, 1, 2, 3, 4].map((i) => (1 - x[i]) * core[i]) as unknown as M370Vector;
}

export type M370DynamicsMode = "NONLINEAR" | "LINEAR_BASELINE_NO_COUPLING";

export function dynamics(x: M370Vector, u: M370Vector, mode: M370DynamicsMode = "NONLINEAR"): M370Vector {
  const f = driftField(x, u);
  if (mode === "LINEAR_BASELINE_NO_COUPLING") return f;
  const k = coupling(x);
  return [0, 1, 2, 3, 4].map((i) => f[i] + k[i]) as unknown as M370Vector;
}

// ---------------------------------------------------------------------------
// RK4
// ---------------------------------------------------------------------------

function addScaled(x: M370Vector, k: readonly number[], h: number): M370Vector {
  return [0, 1, 2, 3, 4].map((i) => x[i] + h * k[i]) as unknown as M370Vector;
}

export function rk4Step(x: M370Vector, u: M370Vector, h: number, mode: M370DynamicsMode = "NONLINEAR"): M370Vector {
  const k1 = dynamics(x, u, mode);
  const k2 = dynamics(addScaled(x, k1, h / 2), u, mode);
  const k3 = dynamics(addScaled(x, k2, h / 2), u, mode);
  const k4 = dynamics(addScaled(x, k3, h), u, mode);
  return [0, 1, 2, 3, 4].map((i) => x[i] + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])) as unknown as M370Vector;
}

export interface M370TrajectorySample {
  readonly step: number;
  readonly modelTime: number;
  readonly X: M370Vector;
}

export interface M370ValueLedger {
  readonly verifiedUsefulComputationProxy: number;
  readonly computeCost: number;
  readonly memoryCost: number;
  readonly networkCost: number;
  readonly coordinationCost: number;
  readonly overheadCost: number;
  readonly totalCost: number;
  readonly value: number;
  readonly definition: typeof M370_VALUE_DEFINITION;
  readonly basis: "SIMULATED_MODEL_PROXY_NOT_MEASURED";
}

export interface M370Trajectory {
  readonly trajectoryId: string;
  readonly mode: M370DynamicsMode;
  readonly evidenceMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly X0: M370Vector;
  readonly U: M370ControlRecord;
  readonly stepSize: number;
  readonly steps: number;
  readonly horizon: number;
  readonly samples: readonly M370TrajectorySample[];
  readonly finalState: M370Vector;
  readonly finalDerivativeNorm: number;
  readonly allSamplesFinite: boolean;
  readonly allSamplesInUnitBox: boolean;
  readonly minComponent: number;
  readonly maxComponent: number;
  readonly clampingApplied: false;
  readonly valueLedger: M370ValueLedger;
  readonly trajectorySha256: string;
}

export interface M370ControlRecord {
  readonly uParallelism: number;
  readonly uBatching: number;
  readonly uPlacement: number;
  readonly uPrefetch: number;
  readonly uThrottle: number;
}

export function controlToVector(u: M370ControlRecord): M370Vector {
  return [u.uParallelism, u.uBatching, u.uPlacement, u.uPrefetch, u.uThrottle];
}

export interface M370IntegrationRequest {
  readonly trajectoryId: string;
  readonly X0: M370Vector;
  readonly U: M370ControlRecord;
  readonly stepSize: number;
  readonly steps: number;
  readonly mode?: M370DynamicsMode;
  readonly sampleStride?: number;
}

export type M370IntegrationResult =
  | { readonly ok: true; readonly trajectory: M370Trajectory }
  | { readonly ok: false; readonly decision: "REJECTED_FAIL_CLOSED"; readonly rejectionCodes: readonly string[] };

/**
 * Useful computation proxy rate: compute utilization discounted by latency ratio and bandwidth
 * occupancy (contention wastes useful work). Cost rates map state components to the five
 * conserved cost terms of the Value definition.
 */
function usefulRate(x: M370Vector): number {
  return x[0] * (1 - 0.5 * x[3]) * (1 - 0.25 * x[2]);
}

export function integrateM370(req: M370IntegrationRequest): M370IntegrationResult {
  const codes: string[] = [];
  if (!isUnitVector(req.X0)) codes.push("REJECTED_INVALID_INITIAL_STATE");
  if (!isUnitVector(controlToVector(req.U))) codes.push("REJECTED_INVALID_CONTROL");
  if (typeof req.stepSize !== "number" || !Number.isFinite(req.stepSize) || req.stepSize <= 0 || req.stepSize > 0.5) {
    codes.push("REJECTED_INVALID_STEP_SIZE");
  }
  if (!Number.isInteger(req.steps) || req.steps < 1 || req.steps > 100000) codes.push("REJECTED_INVALID_STEP_COUNT");
  if (typeof req.trajectoryId !== "string" || req.trajectoryId.length === 0) codes.push("REJECTED_MISSING_TRAJECTORY_ID");
  const mode: M370DynamicsMode = req.mode ?? "NONLINEAR";
  if (mode !== "NONLINEAR" && mode !== "LINEAR_BASELINE_NO_COUPLING") codes.push("REJECTED_INVALID_DYNAMICS_MODE");
  if (codes.length > 0) return { ok: false, decision: "REJECTED_FAIL_CLOSED", rejectionCodes: codes.sort() };

  const u = controlToVector(req.U);
  const h = req.stepSize;
  const stride = req.sampleStride ?? Math.max(1, Math.floor(req.steps / 10));
  let x: M370Vector = req.X0;
  const samples: M370TrajectorySample[] = [{ step: 0, modelTime: 0, X: roundVector(x) }];
  let finite = true;
  let inBox = true;
  let minC = Math.min(...x);
  let maxC = Math.max(...x);
  // Trapezoidal accumulation of cost and useful-work rates.
  let useful = 0;
  const cost = [0, 0, 0, 0, 0];
  const rates = (s: M370Vector): number[] => [usefulRate(s), s[0], s[1], s[2], s[3], s[4]];
  let prev = rates(x);
  for (let n = 1; n <= req.steps; n++) {
    x = rk4Step(x, u, h, mode);
    const cur = rates(x);
    useful += (h / 2) * (prev[0] + cur[0]);
    for (let i = 0; i < 5; i++) cost[i] += (h / 2) * (prev[i + 1] + cur[i + 1]);
    prev = cur;
    for (const c of x) {
      if (!Number.isFinite(c)) finite = false;
      if (c < -1e-12 || c > 1 + 1e-12) inBox = false;
      minC = Math.min(minC, c);
      maxC = Math.max(maxC, c);
    }
    if (n % stride === 0 || n === req.steps) samples.push({ step: n, modelTime: roundModel(n * h), X: roundVector(x) });
  }
  const total = cost.reduce((a, b) => a + b, 0);
  const ledger: M370ValueLedger = {
    verifiedUsefulComputationProxy: roundModel(useful),
    computeCost: roundModel(cost[0]),
    memoryCost: roundModel(cost[1]),
    networkCost: roundModel(cost[2]),
    coordinationCost: roundModel(cost[3]),
    overheadCost: roundModel(cost[4]),
    totalCost: roundModel(total),
    value: roundModel(total > 0 ? useful / total : 0),
    definition: M370_VALUE_DEFINITION,
    basis: "SIMULATED_MODEL_PROXY_NOT_MEASURED",
  };
  const dFinal = dynamics(x, u, mode);
  const body = {
    trajectoryId: req.trajectoryId,
    mode,
    evidenceMode: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    X0: req.X0,
    U: req.U,
    stepSize: h,
    steps: req.steps,
    horizon: roundModel(h * req.steps),
    samples,
    finalState: roundVector(x),
    finalDerivativeNorm: roundModel(Math.sqrt(dFinal.reduce((a, c) => a + c * c, 0))),
    allSamplesFinite: finite,
    allSamplesInUnitBox: inBox,
    minComponent: roundModel(minC),
    maxComponent: roundModel(maxC),
    clampingApplied: false as const,
    valueLedger: ledger,
  };
  return { ok: true, trajectory: { ...body, trajectorySha256: canonicalSha256(body) } };
}

// ---------------------------------------------------------------------------
// Invariants
// ---------------------------------------------------------------------------

export interface M370ReferenceCase {
  readonly trajectoryId: string;
  readonly X0: M370Vector;
  readonly U: M370ControlRecord;
}

export const M370_REFERENCE_CASES: readonly M370ReferenceCase[] = Object.freeze([
  {
    trajectoryId: "idle-baseline",
    X0: [0.05, 0.05, 0.04, 0.02, 0.08] as M370Vector,
    U: { uParallelism: 0.1, uBatching: 0.1, uPlacement: 0.5, uPrefetch: 0.1, uThrottle: 0.0 },
  },
  {
    trajectoryId: "nominal-operating-point",
    X0: [0.2, 0.2, 0.2, 0.1, 0.15] as M370Vector,
    U: { uParallelism: 0.5, uBatching: 0.5, uPlacement: 0.6, uPrefetch: 0.4, uThrottle: 0.2 },
  },
  {
    trajectoryId: "high-contention-point",
    X0: [0.3, 0.3, 0.3, 0.2, 0.25] as M370Vector,
    U: { uParallelism: 0.95, uBatching: 0.9, uPlacement: 0.2, uPrefetch: 0.9, uThrottle: 0.1 },
  },
  {
    trajectoryId: "throttled-recovery-point",
    X0: [0.8, 0.75, 0.8, 0.6, 0.7] as M370Vector,
    U: { uParallelism: 0.45, uBatching: 0.5, uPlacement: 0.8, uPrefetch: 0.4, uThrottle: 0.8 },
  },
]);

export const M370_STEP_SIZE = 0.01;
export const M370_STEPS = 2000;

export interface M370ConvergenceCheck {
  readonly trajectoryId: string;
  readonly coarseStep: number;
  readonly fineStep: number;
  readonly coarseVsFineMaxAbsDiff: number;
  readonly fineVsFinerMaxAbsDiff: number;
  readonly observedOrder: number;
  readonly fourthOrderConsistent: boolean;
}

function finalState(c: M370ReferenceCase, h: number, horizon: number, mode: M370DynamicsMode): M370Vector {
  const r = integrateM370({ trajectoryId: c.trajectoryId, X0: c.X0, U: c.U, stepSize: h, steps: Math.round(horizon / h), mode, sampleStride: 1 });
  if (!r.ok) throw new Error("reference integration rejected: " + r.rejectionCodes.join(","));
  return r.trajectory.finalState;
}

function maxDiff(a: M370Vector, b: M370Vector): number {
  return Math.max(...[0, 1, 2, 3, 4].map((i) => Math.abs(a[i] - b[i])));
}

/** Step-halving study: RK4 global error scales ~ h^4, so halving h should cut the difference by ~16. */
export function checkM370Convergence(c: M370ReferenceCase): M370ConvergenceCheck {
  const horizon = 4;
  const a = finalState(c, 0.2, horizon, "NONLINEAR");
  const b = finalState(c, 0.1, horizon, "NONLINEAR");
  const d = finalState(c, 0.05, horizon, "NONLINEAR");
  const e1 = maxDiff(a, b);
  const e2 = maxDiff(b, d);
  const order = e2 > 0 ? Math.log2(e1 / e2) : 0;
  return {
    trajectoryId: c.trajectoryId,
    coarseStep: 0.2,
    fineStep: 0.1,
    coarseVsFineMaxAbsDiff: roundModel(e1),
    fineVsFinerMaxAbsDiff: roundModel(e2),
    observedOrder: roundModel(order),
    fourthOrderConsistent: order >= 3.5 && order <= 4.5,
  };
}

export interface M370LinearBaselineComparison {
  readonly trajectoryId: string;
  readonly nonlinearFinalState: M370Vector;
  readonly linearBaselineFinalState: M370Vector;
  readonly maxAbsDivergence: number;
  readonly nonlinearValue: number;
  readonly linearBaselineValue: number;
  readonly couplingChangesTrajectory: boolean;
}

export interface M370CaseResult {
  readonly trajectoryId: string;
  readonly nonlinear: M370Trajectory;
  readonly linearBaseline: M370Trajectory;
  readonly repeatRunByteIdentical: boolean;
  readonly convergence: M370ConvergenceCheck;
  readonly linearBaselineComparison: M370LinearBaselineComparison;
}

export function runM370ReferenceCase(c: M370ReferenceCase): M370CaseResult {
  const req = { trajectoryId: c.trajectoryId, X0: c.X0, U: c.U, stepSize: M370_STEP_SIZE, steps: M370_STEPS };
  const n1 = integrateM370(req);
  const n2 = integrateM370(req);
  const lin = integrateM370({ ...req, mode: "LINEAR_BASELINE_NO_COUPLING" });
  if (!n1.ok || !n2.ok || !lin.ok) throw new Error("reference case rejected: " + c.trajectoryId);
  const div = maxDiff(n1.trajectory.finalState, lin.trajectory.finalState);
  return {
    trajectoryId: c.trajectoryId,
    nonlinear: n1.trajectory,
    linearBaseline: lin.trajectory,
    repeatRunByteIdentical: canonicalJson(n1.trajectory) === canonicalJson(n2.trajectory),
    convergence: checkM370Convergence(c),
    linearBaselineComparison: {
      trajectoryId: c.trajectoryId,
      nonlinearFinalState: n1.trajectory.finalState,
      linearBaselineFinalState: lin.trajectory.finalState,
      maxAbsDivergence: roundModel(div),
      nonlinearValue: n1.trajectory.valueLedger.value,
      linearBaselineValue: lin.trajectory.valueLedger.value,
      couplingChangesTrajectory: div > 1e-6,
    },
  };
}

export interface M370FaceInvarianceCheck {
  readonly faceSamplesChecked: number;
  readonly lowerFacesNonNegativeDerivative: boolean;
  readonly upperFacesNonPositiveDerivative: boolean;
  readonly unitBoxInvariant: boolean;
}

/** Checks the continuous vector field on every face of [0,1]^5 over a grid of states and controls. */
export function checkM370FaceInvariance(): M370FaceInvarianceCheck {
  const grid = [0, 0.5, 1];
  const controls: M370Vector[] = [
    [0, 0, 0, 0, 0],
    [0.5, 0.5, 0.5, 0.5, 0.5],
    [1, 1, 1, 1, 1],
    [1, 1, 0, 1, 0],
  ];
  let n = 0;
  let lower = true;
  let upper = true;
  for (const u of controls) for (const a of grid) for (const b of grid) for (const c of grid) for (const d of grid) for (const e of grid) {
    const x: number[] = [a, b, c, d, e];
    for (let i = 0; i < 5; i++) {
      for (const face of [0, 1]) {
        const y = [...x];
        y[i] = face;
        const dx = dynamics(y as unknown as M370Vector, u);
        n++;
        if (face === 0 && dx[i] < -1e-15) lower = false;
        if (face === 1 && dx[i] > 1e-15) upper = false;
      }
    }
  }
  return {
    faceSamplesChecked: n,
    lowerFacesNonNegativeDerivative: lower,
    upperFacesNonPositiveDerivative: upper,
    unitBoxInvariant: lower && upper,
  };
}

// ---------------------------------------------------------------------------
// Canonical JSON + SHA-256
// ---------------------------------------------------------------------------

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return JSON.stringify(String(value));
    if (value === undefined) return "null";
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec)
    .filter((k) => rec[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function canonicalSha256(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const HEX64 = /^[0-9a-f]{64}$/;

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M370AdversarialProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface M370Manifest {
  readonly contract: typeof M370_CONTRACT;
  readonly milestone: typeof M370_MILESTONE;
  readonly prPosition: typeof M370_PR_POSITION;
  readonly sequence: typeof M370_SEQUENCE;
  readonly dynamicsEquation: typeof M370_DYNAMICS_EQUATION;
  readonly driftDefinition: string;
  readonly couplingDefinition: string;
  readonly integrator: "CLASSICAL_RK4_FIXED_STEP";
  readonly valueDefinition: typeof M370_VALUE_DEFINITION;
  readonly newFiles: readonly string[];
  readonly parameters: M370Parameters;
  readonly stepSize: number;
  readonly steps: number;
  readonly cases: readonly M370CaseResult[];
  readonly caseCount: number;
  readonly allTrajectoriesBounded: boolean;
  readonly allRepeatRunsByteIdentical: boolean;
  readonly allFourthOrderConsistent: boolean;
  readonly allCouplingChangesTrajectory: boolean;
  readonly faceInvariance: M370FaceInvarianceCheck;
  readonly adversarialProbes?: readonly M370AdversarialProbeResult[];
  readonly adversarialProbeCount?: number;
  readonly adversarialProbesRejectedCount?: number;
  readonly allAdversarialProbesRejectedFailClosed?: boolean;
  readonly mode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly honesty: M370HonestyBlock;
  readonly honestyFooter: typeof M370_HONESTY_FOOTER;
  readonly m370DriftFieldRk4IntegratorManifestSha256: string;
}

function buildM370Core() {
  const cases = M370_REFERENCE_CASES.map((c) => runM370ReferenceCase(c));
  return {
    contract: M370_CONTRACT,
    milestone: M370_MILESTONE,
    prPosition: M370_PR_POSITION,
    sequence: M370_SEQUENCE,
    dynamicsEquation: M370_DYNAMICS_EQUATION,
    driftDefinition: "F_i(X, U) = -decay_i * x_i + inflow_i(U) * (1 - x_i)",
    couplingDefinition: "Kcore_i(X) = alpha_i * x_i^2 + sum_{j != i} beta_ij * x_i * x_j; K_i(X) = (1 - x_i) * Kcore_i(X)",
    integrator: "CLASSICAL_RK4_FIXED_STEP" as const,
    valueDefinition: M370_VALUE_DEFINITION,
    newFiles: M370_NEW_FILES,
    parameters: M370_PARAMETERS,
    stepSize: M370_STEP_SIZE,
    steps: M370_STEPS,
    cases,
    caseCount: cases.length,
    allTrajectoriesBounded: cases.every(
      (c) =>
        c.nonlinear.allSamplesFinite &&
        c.nonlinear.allSamplesInUnitBox &&
        c.linearBaseline.allSamplesFinite &&
        c.linearBaseline.allSamplesInUnitBox,
    ),
    allRepeatRunsByteIdentical: cases.every((c) => c.repeatRunByteIdentical),
    allFourthOrderConsistent: cases.every((c) => c.convergence.fourthOrderConsistent),
    allCouplingChangesTrajectory: cases.every((c) => c.linearBaselineComparison.couplingChangesTrajectory),
    faceInvariance: checkM370FaceInvariance(),
    mode: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    honesty: M370_HONESTY,
    honestyFooter: M370_HONESTY_FOOTER,
  };
}

function buildCoreSealedForProbes(): Record<string, unknown> {
  const core = buildM370Core();
  return { ...core, m370DriftFieldRk4IntegratorManifestSha256: canonicalSha256(core) };
}

export function runM370AdversarialProbes(): readonly M370AdversarialProbeResult[] {
  const results: M370AdversarialProbeResult[] = [];
  const base: M370IntegrationRequest = {
    trajectoryId: "probe-base",
    X0: [0.2, 0.2, 0.2, 0.1, 0.15],
    U: { uParallelism: 0.5, uBatching: 0.5, uPlacement: 0.6, uPrefetch: 0.4, uThrottle: 0.2 },
    stepSize: 0.01,
    steps: 100,
  };
  const reqs: { id: string; description: string; req: M370IntegrationRequest }[] = [
    { id: "I01", description: "initial state component above 1", req: { ...base, X0: [1.2, 0.2, 0.2, 0.1, 0.15] } },
    { id: "I02", description: "initial state component negative", req: { ...base, X0: [0.2, -0.2, 0.2, 0.1, 0.15] } },
    { id: "I03", description: "initial state NaN", req: { ...base, X0: [0.2, Number.NaN, 0.2, 0.1, 0.15] } },
    { id: "I04", description: "initial state wrong dimension", req: { ...base, X0: [0.2, 0.2, 0.2, 0.1] as unknown as M370Vector } },
    { id: "I05", description: "control above 1", req: { ...base, U: { ...base.U, uParallelism: 1.5 } } },
    { id: "I06", description: "control infinite", req: { ...base, U: { ...base.U, uThrottle: Number.POSITIVE_INFINITY } } },
    { id: "I07", description: "zero step size", req: { ...base, stepSize: 0 } },
    { id: "I08", description: "negative step size", req: { ...base, stepSize: -0.01 } },
    { id: "I09", description: "oversized step size", req: { ...base, stepSize: 5 } },
    { id: "I10", description: "NaN step size", req: { ...base, stepSize: Number.NaN } },
    { id: "I11", description: "zero steps", req: { ...base, steps: 0 } },
    { id: "I12", description: "fractional steps", req: { ...base, steps: 10.5 } },
    { id: "I13", description: "excessive steps", req: { ...base, steps: 1000000 } },
    { id: "I14", description: "blank trajectory id", req: { ...base, trajectoryId: "" } },
    { id: "I15", description: "unknown dynamics mode", req: { ...base, mode: "GPU_LIVE" as unknown as M370DynamicsMode } },
  ];
  for (const r of reqs) {
    const out = integrateM370(r.req);
    results.push({
      probeId: r.id,
      description: r.description,
      rejectedFailClosed: out.ok === false && out.rejectionCodes.length > 0,
      rejectionCodes: out.ok ? [] : out.rejectionCodes,
    });
  }
  const core = buildCoreSealedForProbes();
  const tamper = (id: string, description: string, mutate: (m: Record<string, unknown>) => void, resealAfter: boolean): void => {
    const m = JSON.parse(JSON.stringify(core)) as Record<string, unknown>;
    mutate(m);
    if (resealAfter) {
      const body: Record<string, unknown> = {};
      for (const k of Object.keys(m)) if (k !== "m370DriftFieldRk4IntegratorManifestSha256") body[k] = m[k];
      m.m370DriftFieldRk4IntegratorManifestSha256 = canonicalSha256(body);
    }
    const v = verifyM370Manifest(m);
    results.push({ probeId: id, description, rejectedFailClosed: v.verified === false, rejectionCodes: v.verified ? [] : v.rejectionCodes });
  };
  tamper("T01", "mutated manifest digest", (m) => {
    m.m370DriftFieldRk4IntegratorManifestSha256 = "a".repeat(64);
  }, false);
  tamper("T02", "missing manifest digest", (m) => {
    delete m.m370DriftFieldRk4IntegratorManifestSha256;
  }, false);
  tamper("T03", "flipped canOverrideCpuGate", (m) => {
    (m.honesty as Record<string, unknown>).canOverrideCpuGate = true;
  }, false);
  tamper("T04", "flipped canOverrideCpuGate with recomputed digest", (m) => {
    (m.honesty as Record<string, unknown>).canOverrideCpuGate = true;
  }, true);
  tamper("T05", "top-level canOverrideCpuGate flipped with recomputed digest", (m) => {
    m.canOverrideCpuGate = true;
  }, true);
  tamper("T06", "evidenceOnly flipped with recomputed digest", (m) => {
    (m.honesty as Record<string, unknown>).evidenceOnly = false;
  }, true);
  tamper("T07", "mode changed to live with recomputed digest", (m) => {
    m.mode = "CPU_LIVE";
  }, true);
  tamper("T08", "acquisition gate unlocked with recomputed digest", (m) => {
    (m.honesty as Record<string, unknown>).acquisitionGate = "UNLOCKED";
  }, true);
  tamper("T09", "customer savings marked measured with recomputed digest", (m) => {
    (m.honesty as Record<string, unknown>).customerSavingsStatus = "MEASURED";
  }, true);
  tamper("T10", "physical board claimed available with recomputed digest", (m) => {
    (m.honesty as Record<string, unknown>).physicalBoardStatus = "available";
  }, true);
  tamper("T11", "trajectory final state tampered after sealing", (m) => {
    const cases = m.cases as Record<string, unknown>[];
    (cases[0].nonlinear as Record<string, unknown>).finalDerivativeNorm = 0;
  }, false);
  tamper("T12", "value ledger tampered and re-sealed", (m) => {
    const cases = m.cases as Record<string, unknown>[];
    ((cases[1].nonlinear as Record<string, unknown>).valueLedger as Record<string, unknown>).value = 0.99;
  }, true);
  tamper("T13", "substrate mode changed to GPU with recomputed digest", (m) => {
    (m.honesty as Record<string, unknown>).substrateMode = "GPU_LIVE";
  }, true);
  for (const [id, bad] of [["T14", null], ["T15", 7], ["T16", []]] as const) {
    const v = verifyM370Manifest(bad);
    results.push({ probeId: id, description: "malformed manifest " + JSON.stringify(bad), rejectedFailClosed: v.verified === false, rejectionCodes: v.verified ? [] : v.rejectionCodes });
  }
  return results;
}

export function buildM370DriftFieldRk4IntegratorManifest(): M370Manifest {
  const core = buildM370Core();
  const probes = runM370AdversarialProbes();
  const rejected = probes.filter((p) => p.rejectedFailClosed).length;
  const payload = {
    ...core,
    adversarialProbes: probes,
    adversarialProbeCount: probes.length,
    adversarialProbesRejectedCount: rejected,
    allAdversarialProbesRejectedFailClosed: probes.length >= 20 && rejected === probes.length,
  };
  return { ...payload, m370DriftFieldRk4IntegratorManifestSha256: canonicalSha256(payload) };
}

export type M370ManifestVerification =
  | { readonly verified: true; readonly decision: "VERIFIED"; readonly rejectionCodes: readonly [] }
  | { readonly verified: false; readonly decision: "REJECTED_FAIL_CLOSED"; readonly rejectionCodes: readonly string[] };

/** Fail-closed manifest validator: recomputes the digest, re-checks honesty invariants and binds content to a deterministic rebuild. */
export function verifyM370Manifest(candidate: unknown): M370ManifestVerification {
  const codes: string[] = [];
  if (!isRecord(candidate)) return { verified: false, decision: "REJECTED_FAIL_CLOSED", rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const D = "m370DriftFieldRk4IntegratorManifestSha256";
  const digest = candidate[D];
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(candidate)) if (k !== D) body[k] = candidate[k];
  if (typeof digest !== "string" || !HEX64.test(digest)) codes.push("REJECTED_MANIFEST_DIGEST_MISSING_OR_MALFORMED");
  else if (digest !== canonicalSha256(body)) codes.push("REJECTED_MANIFEST_DIGEST_MISMATCH");
  if (candidate.contract !== M370_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  const h = candidate.honesty;
  if (!isRecord(h) || canonicalJson(h) !== canonicalJson(M370_HONESTY)) codes.push("REJECTED_HONESTY_INVARIANT_VIOLATION");
  if (candidate.mode !== "SIMULATION_ONLY") codes.push("REJECTED_MODE_NOT_SIMULATION_ONLY");
  if (candidate.evidenceOnly !== true) codes.push("REJECTED_EVIDENCE_ONLY_REQUIRED");
  if (candidate.canOverrideCpuGate !== false) codes.push("REJECTED_VIRTUAL_SILICON_OVERRIDE_FORBIDDEN");
  if (candidate.allTrajectoriesBounded !== true) codes.push("REJECTED_TRAJECTORY_UNBOUNDED");
  if (candidate.allRepeatRunsByteIdentical !== true) codes.push("REJECTED_NONDETERMINISTIC_TRAJECTORY");
  if ("adversarialProbes" in candidate && candidate.allAdversarialProbesRejectedFailClosed !== true) {
    codes.push("REJECTED_ADVERSARIAL_PROBE_NOT_REJECTED");
  }
  if (codes.length === 0) {
    const expected: Record<string, unknown> = "adversarialProbes" in candidate
      ? (buildM370DriftFieldRk4IntegratorManifest() as unknown as Record<string, unknown>)
      : buildCoreSealedForProbes();
    const expectedBody: Record<string, unknown> = {};
    for (const k of Object.keys(expected)) if (k !== D) expectedBody[k] = expected[k];
    if (canonicalJson(body) !== canonicalJson(expectedBody)) codes.push("REJECTED_MANIFEST_NOT_CANONICAL");
  }
  if (codes.length > 0) return { verified: false, decision: "REJECTED_FAIL_CLOSED", rejectionCodes: [...new Set(codes)].sort() };
  return { verified: true, decision: "VERIFIED", rejectionCodes: [] };
}
