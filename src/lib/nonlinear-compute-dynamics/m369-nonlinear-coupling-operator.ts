/**
 * M369 Schwarzschild-Inspired Nonlinear Coupling Operator K(X)
 * (aethel.nonlinear-compute-dynamics.m369-nonlinear-coupling-operator/1).
 * PR 2 of 20 in the M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine
 * sequential additive rollout.
 *
 * Implements the nonlinear interaction term K(X) of dX/dt = F(X, U) + K(X) over the canonical
 * state vector X = [C, M, B, L, P] (C compute utilization, M memory pressure, B bandwidth
 * occupancy, L latency ratio, P power/energy proxy), all deterministic model units in [0, 1].
 *
 * Mathematical inspiration only: the Schwarzschild light-ray orbit equation
 *   d^2u/dphi^2 + u = 3 G M u^2 / c^2
 * contains a nonlinear u^2 term that bends trajectories away from the linear solution. By
 * structural analogy, contention in a compute system grows faster than linearly as resources
 * fill up. The core coupling is therefore quadratic and bilinear:
 *
 *   Kcore_i(X) = alpha_i * x_i^2  +  sum_{j != i} beta_ij * x_i * x_j
 *                (u^2 self-contention)   (bilinear cross-scale interaction)
 *
 * and the bounded operator adds a capacity-saturation factor so the unit box stays invariant:
 *
 *   K_i(X) = (1 - x_i) * Kcore_i(X)
 *
 * Kcore is homogeneous of degree 2: Kcore(lambda X) = lambda^2 Kcore(X). Its linearization at
 * the origin is exactly zero, so any linear baseline misses it entirely.
 *
 * Coefficients are fixed, declared model parameters (MODEL_PARAMETER_DECLARED_NOT_FITTED).
 * They are not fitted to measurements here, and no hardware performance is claimed.
 *
 * Self-contained: imports only node:crypto (no dependency on unmerged sibling PRs).
 * Deterministic: no clock, no randomness.
 *
 * Honesty: CPU is the sole live customer execution substrate. Virtual Silicon evidence is
 * SIMULATION_ONLY and can never satisfy or override the CPU_LIVE gate.
 */
import { createHash } from "node:crypto";

export const M369_CONTRACT = "aethel.nonlinear-compute-dynamics.m369-nonlinear-coupling-operator/1" as const;
export const M369_MILESTONE = "M369" as const;
export const M369_PR_POSITION = "PR 2 of 20" as const;
export const M369_SEQUENCE =
  "M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine Sequential Additive Rollout" as const;
export const M369_DYNAMICS_EQUATION = "dX/dt = F(X, U) + K(X)" as const;
export const M369_INSPIRATION =
  "Schwarzschild light-ray orbit equation d^2u/dphi^2 + u = 3GM u^2 / c^2 (nonlinear u^2 term as structural analogy only)" as const;
export const M369_COEFFICIENT_PROVENANCE = "MODEL_PARAMETER_DECLARED_NOT_FITTED" as const;

export const M369_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/nonlinear-compute-dynamics/m369-nonlinear-coupling-operator.ts",
  "scripts/check-m369-nonlinear-coupling-operator.ts",
]);

export const M369_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export interface M369HonestyBlock {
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

export const M369_HONESTY: M369HonestyBlock = Object.freeze({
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
// State and coefficients
// ---------------------------------------------------------------------------

export type M369StateComponent = "C" | "M" | "B" | "L" | "P";
export const M369_STATE_COMPONENTS: readonly M369StateComponent[] = Object.freeze(["C", "M", "B", "L", "P"]);
export const M369_DIMENSION = 5 as const;

export type M369Vector = readonly [number, number, number, number, number];
export type M369Matrix = readonly [M369Vector, M369Vector, M369Vector, M369Vector, M369Vector];

export interface M369CouplingCoefficients {
  readonly provenance: typeof M369_COEFFICIENT_PROVENANCE;
  /** alpha_i: quadratic u^2 self-contention coefficient per component. */
  readonly selfContentionAlpha: M369Vector;
  /** beta_ij: bilinear cross-scale interaction; row i, column j; diagonal must be 0. */
  readonly crossScaleBeta: M369Matrix;
}

export const M369_COEFFICIENTS: M369CouplingCoefficients = Object.freeze({
  provenance: M369_COEFFICIENT_PROVENANCE,
  selfContentionAlpha: Object.freeze([0.3, 0.35, 0.4, 0.45, 0.25] as const),
  crossScaleBeta: Object.freeze([
    Object.freeze([0, 0.1, 0.12, 0.05, 0.04] as const), // C <- M, B, L, P
    Object.freeze([0.12, 0, 0.15, 0.06, 0.05] as const), // M <- C, B, L, P
    Object.freeze([0.14, 0.16, 0, 0.08, 0.05] as const), // B <- C, M, L, P
    Object.freeze([0.18, 0.2, 0.3, 0, 0.06] as const), // L <- C, M, B, P (latency feels bandwidth strongly)
    Object.freeze([0.1, 0.1, 0.12, 0.08, 0] as const), // P <- C, M, B, L
  ] as const),
});

export const M369_FINITE_DIFFERENCE_STEP = 1e-6;
export const M369_JACOBIAN_TOLERANCE = 1e-7;
export const M369_ROUND_DECIMALS = 12;

export function roundModel(v: number): number {
  const f = 10 ** M369_ROUND_DECIMALS;
  const r = Math.round(v * f) / f;
  return Object.is(r, -0) ? 0 : r;
}

function roundVector(v: readonly number[]): M369Vector {
  return [roundModel(v[0]), roundModel(v[1]), roundModel(v[2]), roundModel(v[3]), roundModel(v[4])];
}

export type M369InputRejectionCode =
  | "REJECTED_MALFORMED_STATE"
  | "REJECTED_WRONG_DIMENSION"
  | "REJECTED_NON_FINITE_COMPONENT"
  | "REJECTED_COMPONENT_OUT_OF_BOUNDS";

export type M369StateParse =
  | { readonly ok: true; readonly state: M369Vector }
  | { readonly ok: false; readonly rejectionCodes: readonly M369InputRejectionCode[] };

/** Fail-closed parser: accepts an array of 5 finite numbers in [0, 1] or an object {C, M, B, L, P}. */
export function parseM369State(input: unknown): M369StateParse {
  const codes = new Set<M369InputRejectionCode>();
  let values: unknown[] | null = null;
  if (Array.isArray(input)) {
    values = input;
  } else if (typeof input === "object" && input !== null) {
    const rec = input as Record<string, unknown>;
    const keys = Object.keys(rec);
    if (keys.some((k) => !(M369_STATE_COMPONENTS as readonly string[]).includes(k))) codes.add("REJECTED_MALFORMED_STATE");
    values = M369_STATE_COMPONENTS.map((c) => rec[c]);
  } else {
    codes.add("REJECTED_MALFORMED_STATE");
  }
  if (values !== null) {
    if (values.length !== M369_DIMENSION) codes.add("REJECTED_WRONG_DIMENSION");
    for (const v of values) {
      if (typeof v !== "number" || !Number.isFinite(v)) codes.add("REJECTED_NON_FINITE_COMPONENT");
      else if (v < 0 || v > 1) codes.add("REJECTED_COMPONENT_OUT_OF_BOUNDS");
    }
  }
  if (codes.size > 0 || values === null) {
    return { ok: false, rejectionCodes: [...codes].sort() };
  }
  return { ok: true, state: [values[0] as number, values[1] as number, values[2] as number, values[3] as number, values[4] as number] };
}

// ---------------------------------------------------------------------------
// Coupling operators
// ---------------------------------------------------------------------------

/** Core Schwarzschild-inspired coupling: quadratic u^2 self-contention + bilinear cross-scale terms. */
export function coreCoupling(x: M369Vector, k: M369CouplingCoefficients = M369_COEFFICIENTS): M369Vector {
  const out: number[] = [];
  for (let i = 0; i < M369_DIMENSION; i++) {
    let s = k.selfContentionAlpha[i] * x[i] * x[i];
    for (let j = 0; j < M369_DIMENSION; j++) {
      if (j !== i) s += k.crossScaleBeta[i][j] * x[i] * x[j];
    }
    out.push(s);
  }
  return [out[0], out[1], out[2], out[3], out[4]];
}

/** Bounded coupling K_i(X) = (1 - x_i) * Kcore_i(X); vanishes on x_i = 0 and x_i = 1 faces. */
export function boundedCoupling(x: M369Vector, k: M369CouplingCoefficients = M369_COEFFICIENTS): M369Vector {
  const core = coreCoupling(x, k);
  return [
    (1 - x[0]) * core[0],
    (1 - x[1]) * core[1],
    (1 - x[2]) * core[2],
    (1 - x[3]) * core[3],
    (1 - x[4]) * core[4],
  ];
}

/** Linear baseline: the linearization of K at the origin, which is identically zero. */
export function linearBaselineCoupling(): M369Vector {
  return [0, 0, 0, 0, 0];
}

export function analyticCoreJacobian(x: M369Vector, k: M369CouplingCoefficients = M369_COEFFICIENTS): number[][] {
  const J: number[][] = [];
  for (let i = 0; i < M369_DIMENSION; i++) {
    const row: number[] = [];
    for (let m = 0; m < M369_DIMENSION; m++) {
      if (m === i) {
        let d = 2 * k.selfContentionAlpha[i] * x[i];
        for (let j = 0; j < M369_DIMENSION; j++) if (j !== i) d += k.crossScaleBeta[i][j] * x[j];
        row.push(d);
      } else {
        row.push(k.crossScaleBeta[i][m] * x[i]);
      }
    }
    J.push(row);
  }
  return J;
}

export function analyticBoundedJacobian(x: M369Vector, k: M369CouplingCoefficients = M369_COEFFICIENTS): number[][] {
  const core = coreCoupling(x, k);
  const Jc = analyticCoreJacobian(x, k);
  return Jc.map((row, i) => row.map((v, m) => (m === i ? -core[i] + (1 - x[i]) * v : (1 - x[i]) * v)));
}

export type M369OperatorKind = "CORE" | "BOUNDED";

/**
 * Deterministic central finite-difference Jacobian. The step is shrunk per component so the
 * stencil stays inside [0, 1]; a one-sided second-order stencil is used only if shrinking fails.
 */
export function finiteDifferenceJacobian(x: M369Vector, kind: M369OperatorKind, h: number = M369_FINITE_DIFFERENCE_STEP): number[][] {
  const f = kind === "CORE" ? coreCoupling : boundedCoupling;
  const at = (m: number, value: number): readonly number[] => {
    const y: number[] = [...x];
    y[m] = value;
    return f(y as unknown as M369Vector);
  };
  const cols: number[][] = [];
  for (let m = 0; m < M369_DIMENSION; m++) {
    let col: number[];
    if (x[m] - h >= 0 && x[m] + h <= 1) {
      const fp = at(m, x[m] + h);
      const fm = at(m, x[m] - h);
      col = [0, 1, 2, 3, 4].map((i) => (fp[i] - fm[i]) / (2 * h));
    } else if (x[m] - h < 0) {
      // Forward second-order stencil near the lower face.
      const f0 = at(m, x[m]);
      const f1 = at(m, x[m] + h);
      const f2 = at(m, x[m] + 2 * h);
      col = [0, 1, 2, 3, 4].map((i) => (-3 * f0[i] + 4 * f1[i] - f2[i]) / (2 * h));
    } else {
      // Backward second-order stencil near the upper face.
      const f0 = at(m, x[m]);
      const f1 = at(m, x[m] - h);
      const f2 = at(m, x[m] - 2 * h);
      col = [0, 1, 2, 3, 4].map((i) => (3 * f0[i] - 4 * f1[i] + f2[i]) / (2 * h));
    }
    cols.push(col);
  }
  const J: number[][] = [];
  for (let i = 0; i < M369_DIMENSION; i++) J.push(cols.map((c) => c[i]));
  return J;
}

export function maxAbsMatrixDiff(a: readonly (readonly number[])[], b: readonly (readonly number[])[]): number {
  let m = 0;
  for (let i = 0; i < a.length; i++) for (let j = 0; j < a[i].length; j++) m = Math.max(m, Math.abs(a[i][j] - b[i][j]));
  return m;
}

export function vectorNorm(v: readonly number[]): number {
  return Math.sqrt(v.reduce((acc, c) => acc + c * c, 0));
}

/** Frobenius norm, a deterministic scalar summary of Jacobian sensitivity. */
export function frobeniusNorm(J: readonly (readonly number[])[]): number {
  let s = 0;
  for (const row of J) for (const v of row) s += v * v;
  return Math.sqrt(s);
}

// ---------------------------------------------------------------------------
// Evaluations
// ---------------------------------------------------------------------------

export interface M369CouplingEvaluation {
  readonly evaluationId: string;
  readonly X: M369Vector;
  readonly coreCoupling: M369Vector;
  readonly boundedCoupling: M369Vector;
  readonly linearBaseline: M369Vector;
  readonly nonlinearExcessOverLinearBaseline: number;
  readonly boundedJacobianFiniteDifference: readonly M369Vector[];
  readonly boundedJacobianMaxAbsErrorVsAnalytic: number;
  readonly coreJacobianMaxAbsErrorVsAnalytic: number;
  readonly boundedJacobianFrobeniusNorm: number;
  readonly jacobianMatchesAnalytic: boolean;
  readonly boundedCouplingNonNegative: boolean;
  readonly mode: "SIMULATION_ONLY";
}

export const M369_REFERENCE_STATES: readonly { readonly id: string; readonly X: M369Vector }[] = Object.freeze([
  { id: "origin-zero", X: [0, 0, 0, 0, 0] as M369Vector },
  { id: "idle-baseline", X: [0.05, 0.05, 0.04, 0.02, 0.08] as M369Vector },
  { id: "nominal-operating-point", X: [0.45, 0.4, 0.38, 0.2, 0.35] as M369Vector },
  { id: "high-contention-point", X: [0.82, 0.78, 0.85, 0.55, 0.7] as M369Vector },
  { id: "near-saturation-point", X: [0.95, 0.93, 0.96, 0.9, 0.92] as M369Vector },
  { id: "saturated-boundary-point", X: [1, 1, 1, 1, 1] as M369Vector },
  { id: "bandwidth-dominated-point", X: [0.5, 0.6, 0.97, 0.4, 0.45] as M369Vector },
]);

function toMatrixRows(J: readonly (readonly number[])[]): readonly M369Vector[] {
  return J.map((r) => roundVector(r));
}

export function evaluateM369Coupling(id: string, x: M369Vector): M369CouplingEvaluation {
  const core = coreCoupling(x);
  const bounded = boundedCoupling(x);
  const fdB = finiteDifferenceJacobian(x, "BOUNDED");
  const fdC = finiteDifferenceJacobian(x, "CORE");
  const errB = maxAbsMatrixDiff(fdB, analyticBoundedJacobian(x));
  const errC = maxAbsMatrixDiff(fdC, analyticCoreJacobian(x));
  const baseline = linearBaselineCoupling();
  return {
    evaluationId: id,
    X: x,
    coreCoupling: roundVector(core),
    boundedCoupling: roundVector(bounded),
    linearBaseline: baseline,
    nonlinearExcessOverLinearBaseline: roundModel(vectorNorm(bounded) - vectorNorm(baseline)),
    boundedJacobianFiniteDifference: toMatrixRows(fdB),
    boundedJacobianMaxAbsErrorVsAnalytic: roundModel(errB),
    coreJacobianMaxAbsErrorVsAnalytic: roundModel(errC),
    boundedJacobianFrobeniusNorm: roundModel(frobeniusNorm(fdB)),
    jacobianMatchesAnalytic: errB <= M369_JACOBIAN_TOLERANCE && errC <= M369_JACOBIAN_TOLERANCE,
    boundedCouplingNonNegative: bounded.every((v) => v >= -1e-15),
    mode: "SIMULATION_ONLY",
  };
}

export interface M369HomogeneityCheck {
  readonly baseState: M369Vector;
  readonly lambda: number;
  readonly scaledCoreCoupling: M369Vector;
  readonly lambdaSquaredTimesBaseCoreCoupling: M369Vector;
  readonly maxAbsResidual: number;
  readonly homogeneousDegreeTwo: boolean;
}

export function checkM369Homogeneity(base: M369Vector, lambda: number): M369HomogeneityCheck {
  const scaled: M369Vector = [base[0] * lambda, base[1] * lambda, base[2] * lambda, base[3] * lambda, base[4] * lambda];
  const lhs = coreCoupling(scaled);
  const rhsBase = coreCoupling(base);
  const rhs = rhsBase.map((v) => lambda * lambda * v);
  let res = 0;
  for (let i = 0; i < M369_DIMENSION; i++) res = Math.max(res, Math.abs(lhs[i] - rhs[i]));
  return {
    baseState: base,
    lambda,
    scaledCoreCoupling: roundVector(lhs),
    lambdaSquaredTimesBaseCoreCoupling: roundVector(rhs),
    maxAbsResidual: roundModel(res),
    homogeneousDegreeTwo: res <= 1e-12,
  };
}

export interface M369QuadraticSensitivitySweepPoint {
  readonly load: number;
  readonly X: M369Vector;
  readonly coreCouplingNorm: number;
  readonly linearBaselineNorm: 0;
  readonly normRatioToFirstNonzero: number;
  readonly loadSquaredRatioToFirstNonzero: number;
}

/** Sweeps X = s * direction and shows ||Kcore|| scaling with s^2 while the linear baseline stays 0. */
export function sweepM369QuadraticSensitivity(direction: M369Vector, loads: readonly number[]): readonly M369QuadraticSensitivitySweepPoint[] {
  const norms = loads.map((s) => vectorNorm(coreCoupling([direction[0] * s, direction[1] * s, direction[2] * s, direction[3] * s, direction[4] * s])));
  const firstIdx = loads.findIndex((s) => s > 0);
  return loads.map((s, idx) => ({
    load: s,
    X: roundVector([direction[0] * s, direction[1] * s, direction[2] * s, direction[3] * s, direction[4] * s]),
    coreCouplingNorm: roundModel(norms[idx]),
    linearBaselineNorm: 0 as const,
    normRatioToFirstNonzero: roundModel(norms[idx] / norms[firstIdx]),
    loadSquaredRatioToFirstNonzero: roundModel((s * s) / (loads[firstIdx] * loads[firstIdx])),
  }));
}

export interface M369BoundednessCheck {
  readonly samplesChecked: number;
  readonly allOutputsFinite: boolean;
  readonly allBoundedCouplingNonNegative: boolean;
  readonly maxBoundedCouplingComponent: number;
  readonly vanishesOnLowerFaces: boolean;
  readonly vanishesOnUpperFaces: boolean;
  readonly unitBoxInvariantUnderCouplingAlone: boolean;
}

/** Dense deterministic grid over [0, 1]^5 (5^5 = 3125 points) plus face checks. */
export function checkM369Boundedness(): M369BoundednessCheck {
  const grid = [0, 0.25, 0.5, 0.75, 1];
  let n = 0;
  let finite = true;
  let nonNeg = true;
  let maxComp = 0;
  let lowerOk = true;
  let upperOk = true;
  for (const a of grid) for (const b of grid) for (const c of grid) for (const d of grid) for (const e of grid) {
    const x: M369Vector = [a, b, c, d, e];
    const k = boundedCoupling(x);
    n++;
    for (let i = 0; i < M369_DIMENSION; i++) {
      if (!Number.isFinite(k[i])) finite = false;
      if (k[i] < -1e-15) nonNeg = false;
      maxComp = Math.max(maxComp, k[i]);
      if (x[i] === 0 && Math.abs(k[i]) > 1e-15) lowerOk = false;
      if (x[i] === 1 && Math.abs(k[i]) > 1e-15) upperOk = false;
    }
  }
  return {
    samplesChecked: n,
    allOutputsFinite: finite,
    allBoundedCouplingNonNegative: nonNeg,
    maxBoundedCouplingComponent: roundModel(maxComp),
    vanishesOnLowerFaces: lowerOk,
    vanishesOnUpperFaces: upperOk,
    unitBoxInvariantUnderCouplingAlone: finite && nonNeg && lowerOk && upperOk,
  };
}

// ---------------------------------------------------------------------------
// Adversarial probes
// ---------------------------------------------------------------------------

export interface M369AdversarialProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

export function runM369AdversarialProbes(): readonly M369AdversarialProbeResult[] {
  const inputs: { id: string; description: string; input: unknown }[] = [
    { id: "S01", description: "undefined state", input: undefined },
    { id: "S02", description: "null state", input: null },
    { id: "S03", description: "numeric state", input: 0.5 },
    { id: "S04", description: "string state", input: "0.1,0.2,0.3,0.4,0.5" },
    { id: "S05", description: "four-component state", input: [0.1, 0.2, 0.3, 0.4] },
    { id: "S06", description: "six-component state", input: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6] },
    { id: "S07", description: "NaN component", input: [0.1, Number.NaN, 0.3, 0.4, 0.5] },
    { id: "S08", description: "infinite component", input: [0.1, 0.2, Number.POSITIVE_INFINITY, 0.4, 0.5] },
    { id: "S09", description: "negative component", input: [-0.01, 0.2, 0.3, 0.4, 0.5] },
    { id: "S10", description: "component above 1", input: [0.1, 0.2, 1.01, 0.4, 0.5] },
    { id: "S11", description: "string component", input: [0.1, "0.2", 0.3, 0.4, 0.5] },
    { id: "S12", description: "null component", input: [0.1, 0.2, null, 0.4, 0.5] },
    { id: "S13", description: "object missing P", input: { C: 0.1, M: 0.2, B: 0.3, L: 0.4 } },
    { id: "S14", description: "object with unknown component Q", input: { C: 0.1, M: 0.2, B: 0.3, L: 0.4, P: 0.5, Q: 0.1 } },
    { id: "S15", description: "object component out of bounds", input: { C: 0.1, M: 0.2, B: 0.3, L: 0.4, P: 2 } },
    { id: "S16", description: "nested array component", input: [0.1, [0.2], 0.3, 0.4, 0.5] },
    { id: "S17", description: "boolean component", input: [true, 0.2, 0.3, 0.4, 0.5] },
    { id: "S18", description: "negative infinity component", input: [0.1, 0.2, 0.3, Number.NEGATIVE_INFINITY, 0.5] },
  ];
  const results: M369AdversarialProbeResult[] = inputs.map((p) => {
    const r = parseM369State(p.input);
    return { probeId: p.id, description: p.description, rejectedFailClosed: r.ok === false && r.rejectionCodes.length > 0, rejectionCodes: r.ok ? [] : r.rejectionCodes };
  });

  // Manifest-tampering probes.
  const manifest = buildCoreSealedForProbes();
  const cloneM = (): Record<string, unknown> => JSON.parse(JSON.stringify(manifest)) as Record<string, unknown>;
  const reseal = (m: Record<string, unknown>): void => {
    const body: Record<string, unknown> = {};
    for (const k of Object.keys(m)) if (k !== "m369NonlinearCouplingOperatorManifestSha256") body[k] = m[k];
    m.m369NonlinearCouplingOperatorManifestSha256 = canonicalSha256(body);
  };
  const tamper = (id: string, description: string, mutate: (m: Record<string, unknown>) => void, resealAfter: boolean): void => {
    const m = cloneM();
    mutate(m);
    if (resealAfter) reseal(m);
    const v = verifyM369Manifest(m);
    results.push({ probeId: id, description, rejectedFailClosed: v.verified === false, rejectionCodes: v.verified ? [] : v.rejectionCodes });
  };
  tamper("T01", "mutated manifest digest", (m) => {
    m.m369NonlinearCouplingOperatorManifestSha256 = "f".repeat(64);
  }, false);
  tamper("T02", "missing manifest digest", (m) => {
    delete m.m369NonlinearCouplingOperatorManifestSha256;
  }, false);
  tamper("T03", "flipped canOverrideCpuGate", (m) => {
    (m.honesty as Record<string, unknown>).canOverrideCpuGate = true;
  }, false);
  tamper("T04", "flipped canOverrideCpuGate with recomputed digest", (m) => {
    (m.honesty as Record<string, unknown>).canOverrideCpuGate = true;
  }, true);
  tamper("T05", "evidenceOnly flipped with recomputed digest", (m) => {
    (m.honesty as Record<string, unknown>).evidenceOnly = false;
  }, true);
  tamper("T06", "virtual silicon marked live with recomputed digest", (m) => {
    (m.honesty as Record<string, unknown>).virtualSiliconMode = "LIVE";
  }, true);
  tamper("T07", "acquisition gate unlocked with recomputed digest", (m) => {
    (m.honesty as Record<string, unknown>).acquisitionGate = "UNLOCKED";
  }, true);
  tamper("T08", "customer savings marked measured with recomputed digest", (m) => {
    (m.honesty as Record<string, unknown>).customerSavingsStatus = "MEASURED";
  }, true);
  tamper("T09", "physical board claimed available with recomputed digest", (m) => {
    (m.honesty as Record<string, unknown>).physicalBoardStatus = "available";
  }, true);
  tamper("T10", "coefficient tampered after sealing", (m) => {
    ((m.coefficients as Record<string, unknown>).selfContentionAlpha as number[])[0] = 0.9;
  }, false);
  tamper("T11", "evaluation tampered after sealing", (m) => {
    (m.evaluations as Record<string, unknown>[])[2].nonlinearExcessOverLinearBaseline = 99;
  }, false);
  tamper("T12", "substrate mode changed to GPU with recomputed digest", (m) => {
    (m.honesty as Record<string, unknown>).substrateMode = "GPU_LIVE";
  }, true);
  const nullV = verifyM369Manifest(null);
  results.push({ probeId: "T13", description: "null manifest", rejectedFailClosed: nullV.verified === false, rejectionCodes: nullV.verified ? [] : nullV.rejectionCodes });
  return results;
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

const HEX64 = /^[0-9a-f]{64}$/;

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M369Manifest {
  readonly contract: typeof M369_CONTRACT;
  readonly milestone: typeof M369_MILESTONE;
  readonly prPosition: typeof M369_PR_POSITION;
  readonly sequence: typeof M369_SEQUENCE;
  readonly dynamicsEquation: typeof M369_DYNAMICS_EQUATION;
  readonly mathematicalInspiration: typeof M369_INSPIRATION;
  readonly operatorDefinition: string;
  readonly newFiles: readonly string[];
  readonly stateComponents: readonly M369StateComponent[];
  readonly coefficients: M369CouplingCoefficients;
  readonly finiteDifferenceStep: number;
  readonly jacobianTolerance: number;
  readonly evaluations: readonly M369CouplingEvaluation[];
  readonly evaluationCount: number;
  readonly allJacobiansMatchAnalytic: boolean;
  readonly homogeneityChecks: readonly M369HomogeneityCheck[];
  readonly allHomogeneousDegreeTwo: boolean;
  readonly quadraticSensitivitySweep: readonly M369QuadraticSensitivitySweepPoint[];
  readonly quadraticScalingObserved: boolean;
  readonly linearBaselineIdenticallyZero: boolean;
  readonly boundedness: M369BoundednessCheck;
  readonly adversarialProbes?: readonly M369AdversarialProbeResult[];
  readonly adversarialProbeCount?: number;
  readonly adversarialProbesRejectedCount?: number;
  readonly allAdversarialProbesRejectedFailClosed?: boolean;
  readonly mode: "SIMULATION_ONLY";
  readonly honesty: M369HonestyBlock;
  readonly honestyFooter: typeof M369_HONESTY_FOOTER;
  readonly m369NonlinearCouplingOperatorManifestSha256: string;
}

function buildM369Core(): Omit<M369Manifest, "adversarialProbes" | "adversarialProbeCount" | "adversarialProbesRejectedCount" | "allAdversarialProbesRejectedFailClosed" | "m369NonlinearCouplingOperatorManifestSha256"> {
  const evaluations = M369_REFERENCE_STATES.map((s) => evaluateM369Coupling(s.id, s.X));
  const base: M369Vector = [0.4, 0.35, 0.45, 0.3, 0.25];
  const homogeneityChecks = [0.5, 1.5, 2, 2.5].map((l) => checkM369Homogeneity(base, l));
  const sweep = sweepM369QuadraticSensitivity([0.9, 0.8, 0.85, 0.7, 0.75], [0.1, 0.2, 0.4, 0.6, 0.8, 1.0]);
  const quadraticScalingObserved = sweep.every((p) => Math.abs(p.normRatioToFirstNonzero - p.loadSquaredRatioToFirstNonzero) <= 1e-9);
  return {
    contract: M369_CONTRACT,
    milestone: M369_MILESTONE,
    prPosition: M369_PR_POSITION,
    sequence: M369_SEQUENCE,
    dynamicsEquation: M369_DYNAMICS_EQUATION,
    mathematicalInspiration: M369_INSPIRATION,
    operatorDefinition: "Kcore_i(X) = alpha_i * x_i^2 + sum_{j != i} beta_ij * x_i * x_j; K_i(X) = (1 - x_i) * Kcore_i(X)",
    newFiles: M369_NEW_FILES,
    stateComponents: M369_STATE_COMPONENTS,
    coefficients: M369_COEFFICIENTS,
    finiteDifferenceStep: M369_FINITE_DIFFERENCE_STEP,
    jacobianTolerance: M369_JACOBIAN_TOLERANCE,
    evaluations,
    evaluationCount: evaluations.length,
    allJacobiansMatchAnalytic: evaluations.every((e) => e.jacobianMatchesAnalytic),
    homogeneityChecks,
    allHomogeneousDegreeTwo: homogeneityChecks.every((h) => h.homogeneousDegreeTwo),
    quadraticSensitivitySweep: sweep,
    quadraticScalingObserved,
    linearBaselineIdenticallyZero: linearBaselineCoupling().every((v) => v === 0),
    boundedness: checkM369Boundedness(),
    mode: "SIMULATION_ONLY",
    honesty: M369_HONESTY,
    honestyFooter: M369_HONESTY_FOOTER,
  };
}

export function buildM369NonlinearCouplingOperatorManifest(): M369Manifest {
  const core = buildM369Core();
  const probes = runM369AdversarialProbes();
  const rejected = probes.filter((p) => p.rejectedFailClosed).length;
  const payload = {
    ...core,
    adversarialProbes: probes,
    adversarialProbeCount: probes.length,
    adversarialProbesRejectedCount: rejected,
    allAdversarialProbesRejectedFailClosed: probes.length >= 20 && rejected === probes.length,
  };
  return { ...payload, m369NonlinearCouplingOperatorManifestSha256: canonicalSha256(payload) };
}

export type M369ManifestVerification =
  | { readonly verified: true; readonly decision: "VERIFIED"; readonly rejectionCodes: readonly [] }
  | { readonly verified: false; readonly decision: "REJECTED_FAIL_CLOSED"; readonly rejectionCodes: readonly string[] };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Fail-closed manifest validator: recomputes the digest and re-checks every standing honesty invariant. */
export function verifyM369Manifest(candidate: unknown): M369ManifestVerification {
  const codes: string[] = [];
  if (!isRecord(candidate)) return { verified: false, decision: "REJECTED_FAIL_CLOSED", rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const digest = candidate.m369NonlinearCouplingOperatorManifestSha256;
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(candidate)) if (k !== "m369NonlinearCouplingOperatorManifestSha256") body[k] = candidate[k];
  if (typeof digest !== "string" || !HEX64.test(digest)) codes.push("REJECTED_MANIFEST_DIGEST_MISSING_OR_MALFORMED");
  else if (digest !== canonicalSha256(body)) codes.push("REJECTED_MANIFEST_DIGEST_MISMATCH");
  if (candidate.contract !== M369_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  const h = candidate.honesty;
  if (!isRecord(h) || canonicalJson(h) !== canonicalJson(M369_HONESTY)) codes.push("REJECTED_HONESTY_INVARIANT_VIOLATION");
  if (candidate.mode !== "SIMULATION_ONLY") codes.push("REJECTED_MODE_NOT_SIMULATION_ONLY");
  if (candidate.allJacobiansMatchAnalytic !== true) codes.push("REJECTED_JACOBIAN_MISMATCH");
  if (candidate.allHomogeneousDegreeTwo !== true) codes.push("REJECTED_QUADRATIC_HOMOGENEITY_FAILED");
  const b = candidate.boundedness;
  if (!isRecord(b) || b.unitBoxInvariantUnderCouplingAlone !== true) codes.push("REJECTED_BOUNDEDNESS_FAILED");
  if ("adversarialProbes" in candidate && candidate.allAdversarialProbesRejectedFailClosed !== true) {
    codes.push("REJECTED_ADVERSARIAL_PROBE_NOT_REJECTED");
  }
  // Content binding: a re-sealed body must still equal the deterministically rebuilt manifest.
  if (codes.length === 0) {
    const expected: Record<string, unknown> = "adversarialProbes" in candidate
      ? (buildM369NonlinearCouplingOperatorManifest() as unknown as Record<string, unknown>)
      : buildCoreSealedForProbes();
    const expectedBody: Record<string, unknown> = {};
    for (const k of Object.keys(expected)) if (k !== "m369NonlinearCouplingOperatorManifestSha256") expectedBody[k] = expected[k];
    if (canonicalJson(body) !== canonicalJson(expectedBody)) codes.push("REJECTED_MANIFEST_NOT_CANONICAL");
  }
  if (codes.length > 0) return { verified: false, decision: "REJECTED_FAIL_CLOSED", rejectionCodes: [...new Set(codes)].sort() };
  return { verified: true, decision: "VERIFIED", rejectionCodes: [] };
}

function buildCoreSealedForProbes(): Record<string, unknown> {
  const core = buildM369Core();
  return { ...core, m369NonlinearCouplingOperatorManifestSha256: canonicalSha256(core) };
}
