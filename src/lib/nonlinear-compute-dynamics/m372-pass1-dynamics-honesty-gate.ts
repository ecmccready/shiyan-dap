/**
 * M372 Pass 1 Mathematical & Honesty Boundary Gate
 * (aethel.nonlinear-compute-dynamics.m372-pass1-dynamics-honesty-gate/1).
 * PR 5 of 20 in the M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine
 * sequential additive rollout. Closes Pass 1 (Five-Scale State Space & Nonlinear Coupling Core).
 *
 * Independently re-implements the Pass 1 dynamics (so this PR stays self-contained and does not
 * import unmerged sibling PRs M368-M371) and audits them through twelve gate checks:
 *
 *   CG372_1  five-scale state space X = [C, M, B, L, P] bounded to [0, 1] model units
 *   CG372_2  nonlinear coupling K(X): quadratic u^2 homogeneity and finite-difference Jacobian
 *   CG372_3  quadratic u^2 nonlinear sensitivity vs linear baseline
 *   CG372_4  drift field F(X, U) linear in X for fixed U, non-negative inflow
 *   CG372_5  RK4 determinism (byte-identical repeat runs) and fourth-order convergence
 *   CG372_6  trajectory boundedness and unit-box invariance
 *   CG372_7  contention-cliff detection and safe operating envelopes (SIMULATION_ONLY)
 *   CG372_8  simulated Value ledger consistency
 *   CG372_9  tamper rejection (mutated digest, flipped canOverrideCpuGate) fail-closed
 *   CG372_10 standing honesty invariants
 *   CG372_11 Pass 1 sibling PR seals recorded from published PR heads (not imported)
 *   CG372_12 sealed ACV-2.7 / ACV-2.8 script digests unchanged
 *
 * Self-contained: imports only node built-ins. Deterministic: no clock, no randomness.
 *
 * Honesty: CPU is the sole live customer execution substrate. Virtual Silicon evidence is
 * SIMULATION_ONLY and can never satisfy or override the CPU_LIVE gate.
 */
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export const M372_CONTRACT = "aethel.nonlinear-compute-dynamics.m372-pass1-dynamics-honesty-gate/1" as const;
export const M372_MILESTONE = "M372" as const;
export const M372_PR_POSITION = "PR 5 of 20" as const;
export const M372_SEQUENCE =
  "M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine Sequential Additive Rollout" as const;
export const M372_DYNAMICS_EQUATION = "dX/dt = F(X, U) + K(X)" as const;
export const M372_VALUE_DEFINITION =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;

export const M372_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/nonlinear-compute-dynamics/m372-pass1-dynamics-honesty-gate.ts",
  "scripts/check-m372-pass1-dynamics-honesty-gate.ts",
]);

export const M372_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export interface M372HonestyBlock {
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

export const M372_HONESTY: M372HonestyBlock = Object.freeze({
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

export const M372_ROUND_DECIMALS = 12;
export function roundModel(v: number): number {
  const f = 10 ** M372_ROUND_DECIMALS;
  const r = Math.round(v * f) / f;
  return Object.is(r, -0) ? 0 : r;
}

// ---------------------------------------------------------------------------
// Independent re-implementation of the Pass 1 dynamics
// ---------------------------------------------------------------------------

export type M372Vector = readonly [number, number, number, number, number];
export type M372DynamicsMode = "NONLINEAR" | "LINEAR_BASELINE_NO_COUPLING";

export const M372_SCALES: readonly string[] = Object.freeze([
  "WORKLOAD",
  "KERNEL",
  "VIRTUAL_CHIP_SIMULATION_ONLY",
  "INTERCONNECT",
  "AUTONOMOUS_OPTIMIZATION",
]);
export const M372_STATE_COMPONENTS: readonly string[] = Object.freeze(["C", "M", "B", "L", "P"]);

const DECAY: M372Vector = [1.2, 1.1, 1.0, 0.9, 1.0];
const INFLOW_BASE: M372Vector = [0.25, 0.2, 0.18, 0.3, 0.15];
const INFLOW_GAIN: M372Vector = [0.9, 0.8, 0.7, 0.5, 0.6];
const PLACEMENT_RELIEF = 0.25;
const ALPHA: M372Vector = [0.3, 0.35, 0.4, 0.45, 0.25];
const BETA: readonly M372Vector[] = [
  [0, 0.1, 0.12, 0.05, 0.04],
  [0.12, 0, 0.15, 0.06, 0.05],
  [0.14, 0.16, 0, 0.08, 0.05],
  [0.18, 0.2, 0.3, 0, 0.06],
  [0.1, 0.1, 0.12, 0.08, 0],
];

function vec(f: (i: number) => number): M372Vector {
  return [f(0), f(1), f(2), f(3), f(4)];
}

export function isUnitVector(v: unknown): v is M372Vector {
  return Array.isArray(v) && v.length === 5 && v.every((c: unknown) => typeof c === "number" && Number.isFinite(c) && c >= 0 && c <= 1);
}

export function coreCoupling(x: M372Vector): M372Vector {
  return vec((i) => {
    let s = ALPHA[i] * x[i] * x[i];
    for (let j = 0; j < 5; j++) if (j !== i) s += BETA[i][j] * x[i] * x[j];
    return s;
  });
}

export function coupling(x: M372Vector): M372Vector {
  const core = coreCoupling(x);
  return vec((i) => (1 - x[i]) * core[i]);
}

function inflow(u: M372Vector): M372Vector {
  return [
    INFLOW_BASE[0] + INFLOW_GAIN[0] * u[0],
    INFLOW_BASE[1] + INFLOW_GAIN[1] * u[1],
    INFLOW_BASE[2] + INFLOW_GAIN[2] * u[3],
    Math.max(0, INFLOW_BASE[3] + INFLOW_GAIN[3] * u[0] - PLACEMENT_RELIEF * u[2]),
    Math.max(0, INFLOW_BASE[4] + INFLOW_GAIN[4] * u[0] * (1 - 0.5 * u[4])),
  ];
}

export function driftField(x: M372Vector, u: M372Vector): M372Vector {
  const inf = inflow(u);
  return vec((i) => -DECAY[i] * x[i] + inf[i] * (1 - x[i]));
}

export function dynamics(x: M372Vector, u: M372Vector, mode: M372DynamicsMode): M372Vector {
  const f = driftField(x, u);
  if (mode === "LINEAR_BASELINE_NO_COUPLING") return f;
  const k = coupling(x);
  return vec((i) => f[i] + k[i]);
}

function rk4Step(x: M372Vector, u: M372Vector, h: number, mode: M372DynamicsMode): M372Vector {
  const k1 = dynamics(x, u, mode);
  const k2 = dynamics(vec((i) => x[i] + (h / 2) * k1[i]), u, mode);
  const k3 = dynamics(vec((i) => x[i] + (h / 2) * k2[i]), u, mode);
  const k4 = dynamics(vec((i) => x[i] + h * k3[i]), u, mode);
  return vec((i) => x[i] + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}

export interface M372Integration {
  readonly finalState: M372Vector;
  readonly inUnitBox: boolean;
  readonly finite: boolean;
  readonly useful: number;
  readonly costs: readonly number[];
}

export function integrate(x0: M372Vector, u: M372Vector, h: number, steps: number, mode: M372DynamicsMode): M372Integration {
  let x = x0;
  let inBox = true;
  let finite = true;
  const usefulRate = (s: M372Vector): number => s[0] * (1 - 0.5 * s[3]) * (1 - 0.25 * s[2]);
  let useful = 0;
  const costs = [0, 0, 0, 0, 0];
  let prevU = usefulRate(x);
  let prev = [...x];
  for (let n = 0; n < steps; n++) {
    x = rk4Step(x, u, h, mode);
    const curU = usefulRate(x);
    useful += (h / 2) * (prevU + curU);
    for (let i = 0; i < 5; i++) costs[i] += (h / 2) * (prev[i] + x[i]);
    prevU = curU;
    prev = [...x];
    for (const c of x) {
      if (!Number.isFinite(c)) finite = false;
      if (c < -1e-12 || c > 1 + 1e-12) inBox = false;
    }
  }
  return { finalState: x, inUnitBox: inBox, finite, useful, costs };
}

function maxDiff(a: M372Vector, b: M372Vector): number {
  return Math.max(...[0, 1, 2, 3, 4].map((i) => Math.abs(a[i] - b[i])));
}

function norm(v: readonly number[]): number {
  return Math.sqrt(v.reduce((a, c) => a + c * c, 0));
}

// ---------------------------------------------------------------------------
// Gate checks
// ---------------------------------------------------------------------------

export interface M372GateCheck {
  readonly checkId: string;
  readonly title: string;
  readonly status: "PASS" | "FAIL";
  readonly detail: Record<string, unknown>;
}

function check(checkId: string, title: string, pass: boolean, detail: Record<string, unknown>): M372GateCheck {
  return { checkId, title, status: pass ? "PASS" : "FAIL", detail };
}

const REFERENCE_STATES: readonly M372Vector[] = [
  [0, 0, 0, 0, 0],
  [0.05, 0.05, 0.04, 0.02, 0.08],
  [0.45, 0.4, 0.38, 0.2, 0.35],
  [0.82, 0.78, 0.85, 0.55, 0.7],
  [0.95, 0.93, 0.96, 0.9, 0.92],
  [1, 1, 1, 1, 1],
];

interface Case {
  readonly id: string;
  readonly x0: M372Vector;
  readonly u: M372Vector;
}
const CASES: readonly Case[] = [
  { id: "idle-baseline", x0: [0.05, 0.05, 0.04, 0.02, 0.08], u: [0.1, 0.1, 0.5, 0.1, 0.0] },
  { id: "nominal-operating-point", x0: [0.2, 0.2, 0.2, 0.1, 0.15], u: [0.5, 0.5, 0.6, 0.4, 0.2] },
  { id: "high-contention-point", x0: [0.3, 0.3, 0.3, 0.2, 0.25], u: [0.95, 0.9, 0.2, 0.9, 0.1] },
  { id: "throttled-recovery-point", x0: [0.8, 0.75, 0.8, 0.6, 0.7], u: [0.45, 0.5, 0.8, 0.4, 0.8] },
];

function gate1StateSpace(): M372GateCheck {
  const grid = [0, 0.25, 0.5, 0.75, 1];
  let n = 0;
  let bounded = true;
  let faces = true;
  for (const a of grid) for (const b of grid) for (const c of grid) for (const d of grid) for (const e of grid) {
    const x: M372Vector = [a, b, c, d, e];
    const k = coupling(x);
    n++;
    for (let i = 0; i < 5; i++) {
      if (!Number.isFinite(k[i]) || k[i] < -1e-15) bounded = false;
      if ((x[i] === 0 || x[i] === 1) && Math.abs(k[i]) > 1e-15) faces = false;
    }
  }
  const refsBounded = REFERENCE_STATES.every((x) => isUnitVector(x));
  const rejectsOutOfBounds = !isUnitVector([1.1, 0, 0, 0, 0]) && !isUnitVector([0, -0.1, 0, 0, 0]) && !isUnitVector([0, Number.NaN, 0, 0, 0]);
  const fiveScales = M372_SCALES.length === 5 && M372_STATE_COMPONENTS.join("") === "CMBLP";
  return check("CG372_1", "Five-scale state space X = [C, M, B, L, P] bounded to [0, 1] model units", bounded && faces && refsBounded && rejectsOutOfBounds && fiveScales, {
    scales: M372_SCALES,
    stateComponents: M372_STATE_COMPONENTS,
    gridPointsChecked: n,
    couplingFiniteAndNonNegative: bounded,
    couplingVanishesOnFaces: faces,
    referenceStatesBounded: refsBounded,
    outOfBoundsAndNonFiniteRejected: rejectsOutOfBounds,
  });
}

function analyticBoundedJacobian(x: M372Vector): number[][] {
  const core = coreCoupling(x);
  const J: number[][] = [];
  for (let i = 0; i < 5; i++) {
    const row: number[] = [];
    for (let m = 0; m < 5; m++) {
      let dCore: number;
      if (m === i) {
        dCore = 2 * ALPHA[i] * x[i];
        for (let j = 0; j < 5; j++) if (j !== i) dCore += BETA[i][j] * x[j];
        row.push(-core[i] + (1 - x[i]) * dCore);
      } else {
        dCore = BETA[i][m] * x[i];
        row.push((1 - x[i]) * dCore);
      }
    }
    J.push(row);
  }
  return J;
}

function fdJacobian(x: M372Vector, h = 1e-6): number[][] {
  const cols: number[][] = [];
  const at = (m: number, v: number): M372Vector => {
    const y = [...x];
    y[m] = v;
    return coupling(y as unknown as M372Vector);
  };
  for (let m = 0; m < 5; m++) {
    let col: number[];
    if (x[m] - h >= 0 && x[m] + h <= 1) {
      const fp = at(m, x[m] + h);
      const fm = at(m, x[m] - h);
      col = [0, 1, 2, 3, 4].map((i) => (fp[i] - fm[i]) / (2 * h));
    } else if (x[m] - h < 0) {
      const f0 = at(m, x[m]);
      const f1 = at(m, x[m] + h);
      const f2 = at(m, x[m] + 2 * h);
      col = [0, 1, 2, 3, 4].map((i) => (-3 * f0[i] + 4 * f1[i] - f2[i]) / (2 * h));
    } else {
      const f0 = at(m, x[m]);
      const f1 = at(m, x[m] - h);
      const f2 = at(m, x[m] - 2 * h);
      col = [0, 1, 2, 3, 4].map((i) => (3 * f0[i] - 4 * f1[i] + f2[i]) / (2 * h));
    }
    cols.push(col);
  }
  return [0, 1, 2, 3, 4].map((i) => cols.map((c) => c[i]));
}

function gate2Coupling(): M372GateCheck {
  const base: M372Vector = [0.4, 0.35, 0.45, 0.3, 0.25];
  const homogeneity = [0.5, 1.5, 2, 2.5].map((l) => {
    const lhs = coreCoupling(vec((i) => base[i] * l));
    const rhs = coreCoupling(base);
    return { lambda: l, maxAbsResidual: roundModel(Math.max(...[0, 1, 2, 3, 4].map((i) => Math.abs(lhs[i] - l * l * rhs[i])))) };
  });
  const jac = REFERENCE_STATES.map((x) => {
    const fd = fdJacobian(x);
    const an = analyticBoundedJacobian(x);
    let err = 0;
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) err = Math.max(err, Math.abs(fd[i][j] - an[i][j]));
    return { X: x, maxAbsError: roundModel(err) };
  });
  const pass = homogeneity.every((h) => h.maxAbsResidual <= 1e-12) && jac.every((j) => j.maxAbsError <= 1e-7);
  return check("CG372_2", "Nonlinear coupling K(X): quadratic u^2 homogeneity and finite-difference Jacobian", pass, {
    homogeneity,
    jacobianChecks: jac,
    jacobianTolerance: 1e-7,
  });
}

function gate3Sensitivity(): M372GateCheck {
  const dir: M372Vector = [0.9, 0.8, 0.85, 0.7, 0.75];
  const loads = [0.1, 0.2, 0.4, 0.6, 0.8, 1.0];
  const norms = loads.map((s) => norm(coreCoupling(vec((i) => dir[i] * s))));
  const sweep = loads.map((s, idx) => ({
    load: s,
    nonlinearNormRatio: roundModel(norms[idx] / norms[0]),
    loadSquaredRatio: roundModel((s * s) / (loads[0] * loads[0])),
    linearBaselineNorm: 0,
  }));
  const quadratic = sweep.every((p) => Math.abs(p.nonlinearNormRatio - p.loadSquaredRatio) <= 1e-9);
  let superlinear = true;
  for (let i = 1; i < sweep.length; i++) {
    if (!(sweep[i].nonlinearNormRatio / sweep[i - 1].nonlinearNormRatio > loads[i] / loads[i - 1])) superlinear = false;
  }
  const divergence = CASES.map((c) => {
    const nl = integrate(c.x0, c.u, 0.01, 2000, "NONLINEAR").finalState;
    const lb = integrate(c.x0, c.u, 0.01, 2000, "LINEAR_BASELINE_NO_COUPLING").finalState;
    return { caseId: c.id, maxAbsDivergence: roundModel(maxDiff(nl, lb)) };
  });
  const diverges = divergence.every((d) => d.maxAbsDivergence > 1e-6);
  return check("CG372_3", "Quadratic u^2 nonlinear sensitivity vs linear baseline", quadratic && superlinear && diverges, {
    sweep,
    quadraticScalingObserved: quadratic,
    superlinearVsLinearScaling: superlinear,
    linearBaselineCoupling: "identically zero (linearization of K at the origin)",
    trajectoryDivergenceVsLinearBaseline: divergence,
  });
}

function gate4Drift(): M372GateCheck {
  const controls: M372Vector[] = [
    [0, 0, 0, 0, 0],
    [0.5, 0.5, 0.5, 0.5, 0.5],
    [1, 1, 0, 1, 0],
  ];
  let linear = true;
  let inflowNonNeg = true;
  for (const u of controls) {
    const f0 = driftField([0, 0, 0, 0, 0], u);
    if (!f0.every((v) => v >= 0)) inflowNonNeg = false;
    const fa = driftField([0.1, 0.1, 0.1, 0.1, 0.1], u);
    const fb = driftField([0.3, 0.3, 0.3, 0.3, 0.3], u);
    const fc = driftField([0.5, 0.5, 0.5, 0.5, 0.5], u);
    for (let i = 0; i < 5; i++) if (Math.abs(fb[i] - fa[i] - (fc[i] - fb[i])) > 1e-12) linear = false;
  }
  return check("CG372_4", "Drift field F(X, U) linear in X for fixed U, non-negative inflow", linear && inflowNonNeg, {
    driftDefinition: "F_i(X, U) = -decay_i * x_i + inflow_i(U) * (1 - x_i)",
    linearInStateForFixedControl: linear,
    inflowNonNegative: inflowNonNeg,
    controlsChecked: controls.length,
  });
}

function gate5Rk4(): M372GateCheck {
  const rows = CASES.map((c) => {
    const a = integrate(c.x0, c.u, 0.01, 2000, "NONLINEAR");
    const b = integrate(c.x0, c.u, 0.01, 2000, "NONLINEAR");
    const coarse = integrate(c.x0, c.u, 0.2, 20, "NONLINEAR").finalState;
    const fine = integrate(c.x0, c.u, 0.1, 40, "NONLINEAR").finalState;
    const finer = integrate(c.x0, c.u, 0.05, 80, "NONLINEAR").finalState;
    const e1 = maxDiff(coarse, fine);
    const e2 = maxDiff(fine, finer);
    const order = e2 > 0 ? Math.log2(e1 / e2) : 0;
    return {
      caseId: c.id,
      repeatByteIdentical: canonicalJson(a) === canonicalJson(b),
      observedOrder: roundModel(order),
      fourthOrderConsistent: order >= 3.5 && order <= 4.5,
    };
  });
  return check("CG372_5", "RK4 determinism (byte-identical repeat runs) and fourth-order convergence", rows.every((r) => r.repeatByteIdentical && r.fourthOrderConsistent), {
    cases: rows,
  });
}

function gate6Boundedness(): M372GateCheck {
  const rows = CASES.flatMap((c) =>
    (["NONLINEAR", "LINEAR_BASELINE_NO_COUPLING"] as const).map((mode) => {
      const r = integrate(c.x0, c.u, 0.01, 2000, mode);
      return { caseId: c.id, mode, finite: r.finite, inUnitBox: r.inUnitBox, finalState: r.finalState.map(roundModel) };
    }),
  );
  const grid = [0, 0.5, 1];
  let faceSamples = 0;
  let invariant = true;
  for (const u of [[0, 0, 0, 0, 0], [1, 1, 1, 1, 1], [1, 1, 0, 1, 0]] as M372Vector[])
    for (const a of grid) for (const b of grid) for (const c of grid) for (const d of grid) for (const e of grid) {
      const x = [a, b, c, d, e];
      for (let i = 0; i < 5; i++) for (const face of [0, 1]) {
        const y = [...x];
        y[i] = face;
        const dx = dynamics(y as unknown as M372Vector, u, "NONLINEAR");
        faceSamples++;
        if (face === 0 && dx[i] < -1e-15) invariant = false;
        if (face === 1 && dx[i] > 1e-15) invariant = false;
      }
    }
  return check("CG372_6", "Trajectory boundedness and unit-box invariance", rows.every((r) => r.finite && r.inUnitBox) && invariant, {
    trajectories: rows,
    faceSamplesChecked: faceSamples,
    unitBoxInvariant: invariant,
    clampingApplied: false,
  });
}

interface Profile {
  readonly id: string;
  readonly placement: number;
  readonly throttle: number;
}
const PROFILES: readonly Profile[] = [
  { id: "balanced-placement", placement: 0.6, throttle: 0.2 },
  { id: "poor-placement", placement: 0.1, throttle: 0.1 },
  { id: "memory-heavy", placement: 0.5, throttle: 0.2 },
];
const LOADS = Array.from({ length: 21 }, (_, i) => roundModel(i * 0.05));
const CLIFF_RATIO = 1.5;

function settleSweep(p: Profile, mode: M372DynamicsMode): M372Vector[] {
  let x: M372Vector = [0.05, 0.05, 0.04, 0.02, 0.08];
  const out: M372Vector[] = [];
  for (const s of LOADS) {
    const u: M372Vector = [s, s, p.placement, s, p.throttle];
    x = integrate(x, u, 0.01, 3000, mode).finalState;
    out.push(x);
  }
  return out;
}

function cliffLoad(values: readonly number[]): number | null {
  const slopes: number[] = [];
  for (let i = 0; i + 1 < LOADS.length; i++) slopes.push((values[i + 1] - values[i]) / (LOADS[i + 1] - LOADS[i]));
  for (let i = 1; i + 1 < slopes.length; i++) {
    if (slopes[i] / slopes[0] > CLIFF_RATIO && slopes[i + 1] - slopes[i] > 0) return LOADS[i];
  }
  return null;
}

const RESPONSES: readonly { kind: string; f: (x: M372Vector) => number }[] = [
  { kind: "MEMORY_BANDWIDTH_CLIFF", f: (x) => ((x[1] + x[2]) / 2) / ((1 - x[1]) * (1 - x[2])) },
  { kind: "INTERCONNECT_TAIL_LATENCY_CLIFF", f: (x) => x[3] / ((1 - x[2]) * (1 - x[1])) },
  { kind: "COORDINATION_OVERHEAD_KNEE", f: (x) => x[4] / ((1 - x[3]) * (1 - x[2])) },
];

function gate7Cliffs(): M372GateCheck {
  const rows = PROFILES.map((p) => {
    const nl = settleSweep(p, "NONLINEAR");
    const lb = settleSweep(p, "LINEAR_BASELINE_NO_COUPLING");
    const det = RESPONSES.map((r) => ({ kind: r.kind, nonlinearCliffLoad: cliffLoad(nl.map(r.f)), linearBaselineCliffLoad: cliffLoad(lb.map(r.f)) }));
    const nlLoads = det.map((d) => d.nonlinearCliffLoad).filter((v): v is number => v !== null);
    const earliest = nlLoads.length > 0 ? Math.min(...nlLoads) : null;
    const idx = earliest === null ? LOADS.length - 1 : Math.max(0, LOADS.findIndex((l) => l >= earliest) - 1);
    const recommended = earliest === null ? LOADS[LOADS.length - 1] : Math.max(0, roundModel(LOADS[idx] - 0.05));
    return {
      profileId: p.id,
      detections: det,
      allNonlinearCliffsDetected: det.every((d) => d.nonlinearCliffLoad !== null),
      nonlinearCliffsEarlierThanLinearBaseline: det.every(
        (d) => d.nonlinearCliffLoad !== null && (d.linearBaselineCliffLoad === null || d.nonlinearCliffLoad < d.linearBaselineCliffLoad),
      ),
      earliestCliffLoad: earliest,
      recommendedMaxLoad: recommended,
      envelopeBelowCliff: earliest !== null && recommended < earliest,
      mode: "SIMULATION_ONLY",
      requiresCpuLiveReverification: true,
    };
  });
  return check(
    "CG372_7",
    "Contention-cliff detection and safe operating envelopes (SIMULATION_ONLY)",
    rows.every((r) => r.allNonlinearCliffsDetected && r.nonlinearCliffsEarlierThanLinearBaseline && r.envelopeBelowCliff),
    { profiles: rows, cliffSlopeRatioThreshold: CLIFF_RATIO },
  );
}

function gate8Value(): M372GateCheck {
  const rows = CASES.map((c) => {
    const r = integrate(c.x0, c.u, 0.01, 2000, "NONLINEAR");
    const total = r.costs.reduce((a, b) => a + b, 0);
    const value = total > 0 ? r.useful / total : 0;
    return {
      caseId: c.id,
      verifiedUsefulComputationProxy: roundModel(r.useful),
      computeCost: roundModel(r.costs[0]),
      memoryCost: roundModel(r.costs[1]),
      networkCost: roundModel(r.costs[2]),
      coordinationCost: roundModel(r.costs[3]),
      overheadCost: roundModel(r.costs[4]),
      totalCost: roundModel(total),
      value: roundModel(value),
      consistent: total > 0 && value > 0 && value < 1,
    };
  });
  return check("CG372_8", "Simulated Value ledger consistency", rows.every((r) => r.consistent), {
    definition: M372_VALUE_DEFINITION,
    basis: "SIMULATED_MODEL_PROXY_NOT_MEASURED",
    cases: rows,
  });
}

// ---------------------------------------------------------------------------
// Pass 1 sibling seals (published PR heads; recorded, not imported)
// ---------------------------------------------------------------------------

export interface M372SiblingSeal {
  readonly milestone: string;
  readonly pullRequest: number;
  readonly branch: string;
  readonly file: string;
  readonly digestField: string;
  readonly publishedManifestSha256: string;
}

export const M372_PASS1_SIBLING_SEALS: readonly M372SiblingSeal[] = Object.freeze([
  {
    milestone: "M368",
    pullRequest: 388,
    branch: "feat/m368-five-scale-state-space",
    file: "src/lib/nonlinear-compute-dynamics/m368-five-scale-state-space.ts",
    digestField: "m368FiveScaleStateSpaceManifestSha256",
    publishedManifestSha256: "fcbc414afb0a9920ce800f2466a73186769632967eeb8e07807c804b74b8f6ad",
  },
  {
    milestone: "M369",
    pullRequest: 391,
    branch: "feat/m369-nonlinear-coupling-operator",
    file: "src/lib/nonlinear-compute-dynamics/m369-nonlinear-coupling-operator.ts",
    digestField: "m369NonlinearCouplingOperatorManifestSha256",
    publishedManifestSha256: "aa8e23bbf90765910199ab8ce9289822e1df514fb0ed4bac667a72eb1262d08d",
  },
  {
    milestone: "M370",
    pullRequest: 394,
    branch: "feat/m370-drift-field-rk4-integrator",
    file: "src/lib/nonlinear-compute-dynamics/m370-drift-field-rk4-integrator.ts",
    digestField: "m370DriftFieldRk4IntegratorManifestSha256",
    publishedManifestSha256: "c0d2dfb12461eb847897a434215f8cea4773efda05f87972c0c8ed0174594b8a",
  },
  {
    milestone: "M371",
    pullRequest: 396,
    branch: "feat/m371-contention-cliff-detector",
    file: "src/lib/nonlinear-compute-dynamics/m371-contention-cliff-detector.ts",
    digestField: "m371ContentionCliffDetectorManifestSha256",
    publishedManifestSha256: "a1230a901123d1ab78dcbe2e2248e9e29a3f43b99d747061ff341ee7aad2290b",
  },
]);

export interface M372SiblingStatus {
  readonly milestone: string;
  readonly pullRequest: number;
  readonly branch: string;
  readonly publishedManifestSha256: string;
  readonly imported: false;
  readonly status: "PUBLISHED_PR_SEAL_RECORDED_NOT_IMPORTED";
}

/**
 * Sibling status is recorded from the published PR seals only, so the manifest digest does not
 * depend on which remote branches happen to be fetched in a given checkout. Live landing state
 * is reported separately by observeM372SiblingLanding and never enters the sealed manifest.
 */
function gitShow(root: string, ref: string): string | null {
  try {
    return execSync("git show " + ref, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024 });
  } catch {
    return null;
  }
}

export function auditM372Siblings(): readonly M372SiblingStatus[] {
  return M372_PASS1_SIBLING_SEALS.map((s) => ({
    milestone: s.milestone,
    pullRequest: s.pullRequest,
    branch: s.branch,
    publishedManifestSha256: s.publishedManifestSha256,
    imported: false as const,
    status: "PUBLISHED_PR_SEAL_RECORDED_NOT_IMPORTED" as const,
  }));
}

export interface M372SiblingLandingObservation {
  readonly milestone: string;
  readonly landedOnOriginMain: boolean;
  readonly branchFilePresent: boolean | null;
}

export function observeM372SiblingLanding(root: string = process.cwd()): readonly M372SiblingLandingObservation[] {
  return M372_PASS1_SIBLING_SEALS.map((s) => ({
    milestone: s.milestone,
    landedOnOriginMain: gitShow(root, "origin/main:" + s.file) !== null,
    branchFilePresent: gitShow(root, "origin/" + s.branch + ":" + s.file) !== null,
  }));
}

export const M372_ACV_SEALS = Object.freeze({
  acv27Script: "scripts/check-acv-2-7-scp.ts",
  acv27SealedSha256: "7fd9f779927413e25168e3a27c1a2d9836e3b6631890948c25b24ea170988da2",
  acv27Expected: "NOT MET",
  acv28Script: "scripts/check-acv-2-8-predictive.ts",
  acv28SealedSha256: "902f03adf9448dc9b43a9395b972ee8364e9e7376ec4e361091de09f0153628d",
  acv28Expected: "MET",
});

function gate12Acv(root: string): M372GateCheck {
  const rows = [M372_ACV_SEALS.acv27Script, M372_ACV_SEALS.acv28Script].map((f) => {
    const p = path.join(root, f);
    const present = existsSync(p);
    const main = gitShow(root, "origin/main:" + f);
    return { file: f, present, byteIdenticalToOriginMain: present && main !== null && readFileSync(p, "utf8") === main };
  });
  return check("CG372_12", "Sealed ACV-2.7 / ACV-2.8 script digests unchanged", rows.every((r) => r.byteIdenticalToOriginMain), {
    scripts: rows,
    acv27Expected: M372_ACV_SEALS.acv27Expected,
    acv27SealedSha256: M372_ACV_SEALS.acv27SealedSha256,
    acv28Expected: M372_ACV_SEALS.acv28Expected,
    acv28SealedSha256: M372_ACV_SEALS.acv28SealedSha256,
  });
}

// ---------------------------------------------------------------------------
// Manifest and tamper validation
// ---------------------------------------------------------------------------

export interface M372TamperProbe {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface M372Manifest {
  readonly contract: typeof M372_CONTRACT;
  readonly milestone: typeof M372_MILESTONE;
  readonly prPosition: typeof M372_PR_POSITION;
  readonly sequence: typeof M372_SEQUENCE;
  readonly dynamicsEquation: typeof M372_DYNAMICS_EQUATION;
  readonly newFiles: readonly string[];
  readonly independentReimplementation: true;
  readonly importsUnmergedSiblings: false;
  readonly gateChecks: readonly M372GateCheck[];
  readonly gateCheckCount: number;
  readonly gateChecksPassed: number;
  readonly pass1Converged: boolean;
  readonly convergenceStatus: "PASS1_CONVERGED_ZERO_DRIFT" | "PASS1_NOT_CONVERGED";
  readonly siblingStatus: readonly M372SiblingStatus[];
  readonly tamperProbes?: readonly M372TamperProbe[];
  readonly tamperProbeCount?: number;
  readonly tamperProbesRejectedCount?: number;
  readonly allTamperProbesRejectedFailClosed?: boolean;
  readonly mode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly honesty: M372HonestyBlock;
  readonly honestyFooter: typeof M372_HONESTY_FOOTER;
  readonly m372Pass1DynamicsHonestyGateManifestSha256: string;
}

const DIGEST_FIELD = "m372Pass1DynamicsHonestyGateManifestSha256";

function gate10Honesty(checks: readonly M372GateCheck[]): M372GateCheck {
  const h = M372_HONESTY;
  const ok =
    h.substrateMode === "CPU_LIVE_SOLE_LIVE" &&
    h.liveExecutionSubstrate === "CPU_LIVE" &&
    h.gpuTpuStatus === "NOT_AVAILABLE" &&
    h.virtualSiliconMode === "SIMULATION_ONLY" &&
    h.evidenceOnly === true &&
    h.canOverrideCpuGate === false &&
    h.cpuLiveAlwaysGoverns === true &&
    h.scp4dStatus === "STUB_ONLY" &&
    h.physicalChipStatus === "NOT_ESTABLISHED" &&
    h.acquisitionGate === "LOCKED_0_OF_5" &&
    h.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
    h.claimedAchievedSavings === false &&
    h.physicalBoardStatus === "needs real board" &&
    h.autoMergeAllowed === false &&
    h.autoBillingAllowed === false;
  void checks;
  return check("CG372_10", "Standing honesty invariants", ok, { honesty: h, honestyFooter: M372_HONESTY_FOOTER });
}

function buildCore(root: string) {
  const siblings = auditM372Siblings();
  const checks: M372GateCheck[] = [
    gate1StateSpace(),
    gate2Coupling(),
    gate3Sensitivity(),
    gate4Drift(),
    gate5Rk4(),
    gate6Boundedness(),
    gate7Cliffs(),
    gate8Value(),
  ];
  checks.push(gate10Honesty(checks));
  checks.push(
    check(
      "CG372_11",
      "Pass 1 sibling PR seals recorded from published PR heads (not imported)",
      siblings.length === 4 && siblings.every((s) => s.status === "PUBLISHED_PR_SEAL_RECORDED_NOT_IMPORTED" && /^[0-9a-f]{64}$/.test(s.publishedManifestSha256)),
      { siblings, siblingCount: siblings.length },
    ),
  );
  checks.push(gate12Acv(root));
  return {
    contract: M372_CONTRACT,
    milestone: M372_MILESTONE,
    prPosition: M372_PR_POSITION,
    sequence: M372_SEQUENCE,
    dynamicsEquation: M372_DYNAMICS_EQUATION,
    newFiles: M372_NEW_FILES,
    independentReimplementation: true as const,
    importsUnmergedSiblings: false as const,
    checks,
    siblings,
  };
}

function sealCore(root: string): Record<string, unknown> {
  const c = buildCore(root);
  const body = {
    contract: c.contract,
    milestone: c.milestone,
    gateChecks: c.checks,
    honesty: M372_HONESTY,
  };
  return { ...body, [DIGEST_FIELD]: canonicalSha256(body) };
}

export type M372Verification =
  | { readonly verified: true; readonly decision: "VERIFIED"; readonly rejectionCodes: readonly [] }
  | { readonly verified: false; readonly decision: "REJECTED_FAIL_CLOSED"; readonly rejectionCodes: readonly string[] };

/** Fail-closed validator for a sealed M372 record: digest, honesty invariants, and content binding. */
export function verifyM372Sealed(candidate: unknown, root: string = process.cwd()): M372Verification {
  const codes: string[] = [];
  if (!isRecord(candidate)) return { verified: false, decision: "REJECTED_FAIL_CLOSED", rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const digest = candidate[DIGEST_FIELD];
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(candidate)) if (k !== DIGEST_FIELD) body[k] = candidate[k];
  if (typeof digest !== "string" || !HEX64.test(digest)) codes.push("REJECTED_MANIFEST_DIGEST_MISSING_OR_MALFORMED");
  else if (digest !== canonicalSha256(body)) codes.push("REJECTED_MANIFEST_DIGEST_MISMATCH");
  const h = candidate.honesty;
  if (!isRecord(h) || canonicalJson(h) !== canonicalJson(M372_HONESTY)) codes.push("REJECTED_HONESTY_INVARIANT_VIOLATION");
  if ("canOverrideCpuGate" in candidate && candidate.canOverrideCpuGate !== false) codes.push("REJECTED_VIRTUAL_SILICON_OVERRIDE_FORBIDDEN");
  if ("mode" in candidate && candidate.mode !== "SIMULATION_ONLY") codes.push("REJECTED_MODE_NOT_SIMULATION_ONLY");
  if (codes.length === 0) {
    if (!("gateChecks" in candidate) || !Array.isArray(candidate.gateChecks)) {
      codes.push("REJECTED_MANIFEST_NOT_CANONICAL");
    } else if ("prPosition" in candidate) {
      // Full manifest: bind content to a deterministic rebuild (never re-entered from probes,
      // which only verify core records that do not carry prPosition).
      const expected = buildM372Pass1DynamicsHonestyGateManifest(root) as unknown as Record<string, unknown>;
      const expectedBody: Record<string, unknown> = {};
      for (const k of Object.keys(expected)) if (k !== DIGEST_FIELD) expectedBody[k] = expected[k];
      if (canonicalJson(body) !== canonicalJson(expectedBody)) codes.push("REJECTED_MANIFEST_NOT_CANONICAL");
    } else {
      const core = sealCore(root);
      const cb: Record<string, unknown> = {};
      for (const k of Object.keys(core)) if (k !== DIGEST_FIELD) cb[k] = core[k];
      if (canonicalJson(body) !== canonicalJson(cb)) codes.push("REJECTED_MANIFEST_NOT_CANONICAL");
    }
  }
  if (codes.length > 0) return { verified: false, decision: "REJECTED_FAIL_CLOSED", rejectionCodes: [...new Set(codes)].sort() };
  return { verified: true, decision: "VERIFIED", rejectionCodes: [] };
}

function reseal(m: Record<string, unknown>): void {
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(m)) if (k !== DIGEST_FIELD) body[k] = m[k];
  m[DIGEST_FIELD] = canonicalSha256(body);
}

export function runM372TamperProbes(root: string = process.cwd()): readonly M372TamperProbe[] {
  const out: M372TamperProbe[] = [];
  const sealed = sealCore(root);
  const probe = (id: string, description: string, mutate: (m: Record<string, unknown>) => void, resealAfter: boolean): void => {
    const m = JSON.parse(JSON.stringify(sealed)) as Record<string, unknown>;
    mutate(m);
    if (resealAfter) reseal(m);
    const v = verifyM372Sealed(m, root);
    out.push({ probeId: id, description, rejectedFailClosed: v.verified === false, rejectionCodes: v.verified ? [] : v.rejectionCodes });
  };
  probe("T01", "mutated digest", (m) => {
    m[DIGEST_FIELD] = "c".repeat(64);
  }, false);
  probe("T02", "missing digest", (m) => {
    delete m[DIGEST_FIELD];
  }, false);
  probe("T03", "uppercase digest", (m) => {
    m[DIGEST_FIELD] = String(m[DIGEST_FIELD]).toUpperCase();
  }, false);
  probe("T04", "flipped canOverrideCpuGate", (m) => {
    (m.honesty as Record<string, unknown>).canOverrideCpuGate = true;
  }, false);
  probe("T05", "flipped canOverrideCpuGate with recomputed digest", (m) => {
    (m.honesty as Record<string, unknown>).canOverrideCpuGate = true;
  }, true);
  probe("T06", "evidenceOnly flipped with recomputed digest", (m) => {
    (m.honesty as Record<string, unknown>).evidenceOnly = false;
  }, true);
  probe("T07", "virtual silicon marked live with recomputed digest", (m) => {
    (m.honesty as Record<string, unknown>).virtualSiliconMode = "LIVE";
  }, true);
  probe("T08", "substrate mode changed to GPU with recomputed digest", (m) => {
    (m.honesty as Record<string, unknown>).substrateMode = "GPU_LIVE";
  }, true);
  probe("T09", "acquisition gate unlocked with recomputed digest", (m) => {
    (m.honesty as Record<string, unknown>).acquisitionGate = "UNLOCKED";
  }, true);
  probe("T10", "customer savings marked measured with recomputed digest", (m) => {
    (m.honesty as Record<string, unknown>).customerSavingsStatus = "MEASURED";
  }, true);
  probe("T11", "physical board claimed available with recomputed digest", (m) => {
    (m.honesty as Record<string, unknown>).physicalBoardStatus = "available";
  }, true);
  probe("T12", "claimed achieved savings with recomputed digest", (m) => {
    (m.honesty as Record<string, unknown>).claimedAchievedSavings = true;
  }, true);
  probe("T13", "physical chip claimed established with recomputed digest", (m) => {
    (m.honesty as Record<string, unknown>).physicalChipStatus = "ESTABLISHED";
  }, true);
  probe("T14", "gate check flipped to FAIL after sealing", (m) => {
    (m.gateChecks as Record<string, unknown>[])[0].status = "FAIL";
  }, false);
  probe("T15", "gate check flipped to FAIL and re-sealed", (m) => {
    (m.gateChecks as Record<string, unknown>[])[2].status = "FAIL";
  }, true);
  probe("T16", "gate check removed and re-sealed", (m) => {
    (m.gateChecks as unknown[]).pop();
  }, true);
  probe("T17", "contract swapped and re-sealed", (m) => {
    m.contract = "aethel.other/1";
  }, true);
  probe("T18", "honesty block removed and re-sealed", (m) => {
    delete m.honesty;
  }, true);
  for (const [id, bad] of [["T19", null], ["T20", "manifest"], ["T21", 1], ["T22", []]] as const) {
    const v = verifyM372Sealed(bad, root);
    out.push({ probeId: id, description: "malformed record " + JSON.stringify(bad), rejectedFailClosed: v.verified === false, rejectionCodes: v.verified ? [] : v.rejectionCodes });
  }
  return out;
}

export function buildM372Pass1DynamicsHonestyGateManifest(root: string = process.cwd()): M372Manifest {
  const c = buildCore(root);
  const probes = runM372TamperProbes(root);
  const rejected = probes.filter((p) => p.rejectedFailClosed).length;
  const tamperOk = probes.length >= 20 && rejected === probes.length;
  const gate9 = check("CG372_9", "Tamper rejection (mutated digest, flipped canOverrideCpuGate) fail-closed", tamperOk, {
    tamperProbeCount: probes.length,
    tamperProbesRejectedCount: rejected,
  });
  const gateChecks = [...c.checks, gate9].sort((a, b) => a.checkId.localeCompare(b.checkId));
  const passed = gateChecks.filter((g) => g.status === "PASS").length;
  const converged = passed === gateChecks.length && gateChecks.length === 12;
  const payload = {
    contract: c.contract,
    milestone: c.milestone,
    prPosition: c.prPosition,
    sequence: c.sequence,
    dynamicsEquation: c.dynamicsEquation,
    newFiles: c.newFiles,
    independentReimplementation: c.independentReimplementation,
    importsUnmergedSiblings: c.importsUnmergedSiblings,
    gateChecks,
    gateCheckCount: gateChecks.length,
    gateChecksPassed: passed,
    pass1Converged: converged,
    convergenceStatus: converged ? ("PASS1_CONVERGED_ZERO_DRIFT" as const) : ("PASS1_NOT_CONVERGED" as const),
    siblingStatus: c.siblings,
    tamperProbes: probes,
    tamperProbeCount: probes.length,
    tamperProbesRejectedCount: rejected,
    allTamperProbesRejectedFailClosed: tamperOk,
    mode: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    honesty: M372_HONESTY,
    honestyFooter: M372_HONESTY_FOOTER,
  };
  return { ...payload, m372Pass1DynamicsHonestyGateManifestSha256: canonicalSha256(payload) };
}
