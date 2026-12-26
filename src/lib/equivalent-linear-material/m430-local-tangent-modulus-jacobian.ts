/**
 * M430 Local Tangent Modulus Jacobian J(X_0) = d(F + K)/dX |_{X_0} and Linearization Radius
 * (aethel.equivalent-linear-material.m430-local-tangent-modulus-jacobian/1).
 * PR 3 of 20 in the M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine
 * sequential additive rollout (Pass 1).
 *
 * Small-strain linearization: around an operating state X_0 the nonlinear foundry dynamics
 *   G(X) = F(X, U) + K_foundry(X)        (M388; F = M370 drift, K_foundry_i = g_i (1 - x_i) Kcore_i)
 * is replaced by its first-order Taylor expansion
 *   G(X_0 + dX) ~= G(X_0) + J(X_0) dX,    J(X_0) = dG/dX |_{X_0}   (the tangent modulus).
 *
 * Analytic tangent modulus (unrounded dynamics):
 *   dF_i/dx_i = -(decay_i + inflow_i(U)),            dF_i/dx_j = 0 (j != i)
 *   dKcore_i/dx_i = 2 alpha_i x_i + sum_{j!=i} beta_ij x_j,   dKcore_i/dx_j = beta_ij x_i
 *   dK_i/dx_i = g_i [ -Kcore_i + (1 - x_i) dKcore_i/dx_i ],   dK_i/dx_j = g_i (1 - x_i) beta_ij x_i
 *
 * Linearization radius: the largest r such that the absolute Taylor remainder
 *   ||G(X_0 + dX) - G(X_0) - J(X_0) dX||_inf <= TOLERANCE
 * for every sampled perturbation dX with ||dX||_inf <= r that stays inside [0, 1]^5. Found by bisection.
 *
 * Operating points X_0 are the measured CPU_LIVE surface states of the M373 observation adapter
 * (M254 Blackwell-reference suite, baseline and structured schedules).
 *
 * Honesty: SIMULATION_ONLY linearization of a model; not a physical tangent modulus. The M388 dynamics
 * are evaluated unrounded here (M388 rounds outputs to 12 decimals). virtualMaterialModel: true,
 * physicalSiliconRequired: false, canOverrideCpuGate: false.
 */
import { createHash } from "node:crypto";
import { M388_CONTRACT, buildFoundryGainTable, type M388FoundryGain } from "../nonlinear-foundry/m388-foundry-nonlinear-state-equations";
import { M369_COEFFICIENTS } from "../nonlinear-compute-dynamics/m369-nonlinear-coupling-operator";
import { M370_PARAMETERS, driftField, inflow } from "../nonlinear-compute-dynamics/m370-drift-field-rk4-integrator";
import {
  M373_CONTRACT,
  runM373ObservationAdapter,
  verifyM373ObservationManifest,
} from "../nonlinear-compute-dynamics/m373-m254-dynamics-observation-adapter";

export const M430_CONTRACT = "aethel.equivalent-linear-material.m430-local-tangent-modulus-jacobian/1" as const;
export const M430_MILESTONE = "M430" as const;
export const M430_PR_POSITION = "PR 3 of 20" as const;
export const M430_PASS = "PASS_1_EQUIVALENT_LINEAR_CORE" as const;
export const M430_SEQUENCE =
  "M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine Sequential Additive Rollout" as const;
export const M430_OPERATOR = "J(X_0) = d(F + K)/dX |_{X_0}" as const;

export const M430_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/equivalent-linear-material/m430-local-tangent-modulus-jacobian.ts",
  "scripts/check-m430-local-tangent-modulus-jacobian.ts",
]);

export const M430_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export interface M430HonestyBlock {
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

export const M430_HONESTY: M430HonestyBlock = Object.freeze({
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

export type M430Vector = readonly [number, number, number, number, number];
export type M430Matrix = readonly [M430Vector, M430Vector, M430Vector, M430Vector, M430Vector];
export const M430_COMPONENTS = Object.freeze(["C", "M", "B", "L", "P"] as const);
export const M430_LINEARIZATION_TOLERANCE = 1e-3 as const;
export const M430_FINITE_DIFFERENCE_STEP = 1e-6 as const;
export const M430_CONTROL: M430Vector = Object.freeze([0.6, 0.5, 0.5, 0.5, 0.5] as const);

export function round12(v: number): number {
  const r = Math.round(v * 1e12) / 1e12;
  return Object.is(r, -0) ? 0 : r;
}
function rv(v: readonly number[]): M430Vector {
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
export function isUnitVector(v: unknown): v is M430Vector {
  return Array.isArray(v) && v.length === 5 && v.every((c: unknown) => typeof c === "number" && Number.isFinite(c) && c >= 0 && c <= 1);
}

const IDX = [0, 1, 2, 3, 4] as const;

function coreCoupling(x: readonly number[]): number[] {
  return IDX.map((i) => {
    let s = M369_COEFFICIENTS.selfContentionAlpha[i] * x[i] * x[i];
    for (const j of IDX) if (j !== i) s += M369_COEFFICIENTS.crossScaleBeta[i][j] * x[i] * x[j];
    return s;
  });
}

/** Unrounded G(X) = F(X, U) + K_foundry(X). */
export function foundryDynamicsUnrounded(x: M430Vector, u: M430Vector, gain: M430Vector): number[] {
  const f = driftField(x, u);
  const core = coreCoupling(x);
  return IDX.map((i) => f[i] + gain[i] * (1 - x[i]) * core[i]);
}

/** Analytic tangent modulus J = d(F + K_foundry)/dX at x for fixed control u. */
export function tangentModulusJacobian(x: M430Vector, u: M430Vector, gain: M430Vector): number[][] {
  const inf = inflow(u);
  const core = coreCoupling(x);
  const rows: number[][] = [];
  for (const i of IDX) {
    const row: number[] = [];
    for (const j of IDX) {
      let dF = 0;
      let dK = 0;
      if (i === j) {
        dF = -(M370_PARAMETERS.decay[i] + inf[i]);
        let dCore = 2 * M369_COEFFICIENTS.selfContentionAlpha[i] * x[i];
        for (const k of IDX) if (k !== i) dCore += M369_COEFFICIENTS.crossScaleBeta[i][k] * x[k];
        dK = gain[i] * (-core[i] + (1 - x[i]) * dCore);
      } else {
        dK = gain[i] * (1 - x[i]) * M369_COEFFICIENTS.crossScaleBeta[i][j] * x[i];
      }
      row.push(dF + dK);
    }
    rows.push(row);
  }
  return rows;
}

/** Central finite-difference Jacobian of the unrounded dynamics. */
export function finiteDifferenceJacobian(x: M430Vector, u: M430Vector, gain: M430Vector, h: number = M430_FINITE_DIFFERENCE_STEP): number[][] {
  const cols: number[][] = [];
  for (const j of IDX) {
    const xp = [...x];
    const xm = [...x];
    xp[j] += h;
    xm[j] -= h;
    const gp = foundryDynamicsUnrounded(xp as unknown as M430Vector, u, gain);
    const gm = foundryDynamicsUnrounded(xm as unknown as M430Vector, u, gain);
    cols.push(IDX.map((i) => (gp[i] - gm[i]) / (2 * h)));
  }
  return IDX.map((i) => IDX.map((j) => cols[j][i]));
}

export function maxAbsMatrixDiff(a: readonly (readonly number[])[], b: readonly (readonly number[])[]): number {
  let m = 0;
  for (const i of IDX) for (const j of IDX) m = Math.max(m, Math.abs(a[i][j] - b[i][j]));
  return m;
}

function matVec(j: readonly (readonly number[])[], d: readonly number[]): number[] {
  return IDX.map((i) => ([0, 1, 2, 3, 4] as number[]).reduce((a, k) => a + j[i][k] * d[k], 0));
}

/** Deterministic perturbation directions: 10 axis directions (+/- e_i) and 32 cube corners (+/-1)^5. */
export function perturbationDirections(): number[][] {
  const dirs: number[][] = [];
  for (const i of IDX) {
    const p = [0, 0, 0, 0, 0];
    p[i] = 1;
    dirs.push([...p]);
    p[i] = -1;
    dirs.push([...p]);
  }
  for (let mask = 0; mask < 32; mask++) dirs.push(IDX.map((i) => ((mask >> i) & 1 ? 1 : -1)));
  return dirs;
}

const DIRECTIONS = perturbationDirections();

/** Max absolute Taylor remainder over sampled perturbations with ||dX||_inf = r that remain in [0, 1]^5. */
export function maxTaylorRemainder(x0: M430Vector, u: M430Vector, gain: M430Vector, jac: readonly (readonly number[])[], r: number): { remainder: number; samples: number } {
  const g0 = foundryDynamicsUnrounded(x0, u, gain);
  let worst = 0;
  let samples = 0;
  for (const dir of DIRECTIONS) {
    const x1 = IDX.map((i) => x0[i] + r * dir[i]);
    if (!x1.every((v) => v >= -1e-15 && v <= 1 + 1e-15)) continue;
    samples++;
    const g1 = foundryDynamicsUnrounded(x1 as unknown as M430Vector, u, gain);
    const lin = matVec(jac, IDX.map((i) => r * dir[i]));
    for (const i of IDX) worst = Math.max(worst, Math.abs(g1[i] - g0[i] - lin[i]));
  }
  return { remainder: worst, samples };
}

export interface M430LinearizationRadius {
  readonly radius: number;
  readonly tolerance: number;
  readonly remainderAtRadius: number;
  readonly remainderAtDoubleRadius: number | null;
  readonly limitedByDomainBoundary: boolean;
  readonly quadraticRemainderRatio: number | null;
}

export function linearizationRadius(x0: M430Vector, u: M430Vector, gain: M430Vector, jac: readonly (readonly number[])[], tol: number = M430_LINEARIZATION_TOLERANCE): M430LinearizationRadius {
  const domainLimit = Math.max(...IDX.map((i) => Math.max(x0[i], 1 - x0[i])));
  const hi0 = Math.min(1, domainLimit);
  const atHi = maxTaylorRemainder(x0, u, gain, jac, hi0);
  let radius: number;
  let limited = false;
  if (atHi.remainder <= tol) {
    radius = hi0;
    limited = true;
  } else {
    let lo = 0;
    let hi = hi0;
    for (let it = 0; it < 60; it++) {
      const mid = (lo + hi) / 2;
      if (maxTaylorRemainder(x0, u, gain, jac, mid).remainder <= tol) lo = mid;
      else hi = mid;
    }
    radius = lo;
  }
  const rem = maxTaylorRemainder(x0, u, gain, jac, radius).remainder;
  const dbl = radius * 2 <= hi0 ? maxTaylorRemainder(x0, u, gain, jac, radius * 2).remainder : null;
  const half = maxTaylorRemainder(x0, u, gain, jac, radius / 2).remainder;
  return {
    radius: round12(radius),
    tolerance: tol,
    remainderAtRadius: round12(rem),
    remainderAtDoubleRadius: dbl === null ? null : round12(dbl),
    limitedByDomainBoundary: limited,
    quadraticRemainderRatio: rem > 1e-14 ? round12(half / rem) : null,
  };
}

export interface M430TangentRecord {
  readonly recordId: string;
  readonly observationId: string;
  readonly classId: string;
  readonly schedule: string;
  readonly substrate: "CPU_LIVE";
  readonly operatingPoint: M430Vector;
  readonly control: M430Vector;
  readonly gainEntryId: string;
  readonly topology: string;
  readonly scaleTier: string;
  readonly dynamicsAtOperatingPoint: M430Vector;
  readonly tangentModulus: M430Matrix;
  readonly finiteDifferenceMaxAbsError: number;
  readonly linearization: M430LinearizationRadius;
  readonly remainderInsideRadiusWithinTolerance: boolean;
  readonly recordSha256: string;
}

export function buildTangentRecord(
  obs: { observationId: string; classId: string; schedule: string; state: M430Vector },
  g: M388FoundryGain,
): M430TangentRecord {
  const x0 = obs.state;
  if (!isUnitVector(x0)) throw new Error("M430: operating point outside [0, 1]^5: " + obs.observationId);
  const u = M430_CONTROL;
  const jac = tangentModulusJacobian(x0, u, g.gain);
  const fd = finiteDifferenceJacobian(x0, u, g.gain);
  const lin = linearizationRadius(x0, u, g.gain, jac);
  const body = {
    recordId: "m430-" + obs.observationId + "-" + g.entryId,
    observationId: obs.observationId,
    classId: obs.classId,
    schedule: obs.schedule,
    substrate: "CPU_LIVE" as const,
    operatingPoint: x0,
    control: u,
    gainEntryId: g.entryId,
    topology: g.topology as string,
    scaleTier: g.scaleTier as string,
    dynamicsAtOperatingPoint: rv(foundryDynamicsUnrounded(x0, u, g.gain)),
    tangentModulus: jac.map((row) => rv(row)) as unknown as M430Matrix,
    finiteDifferenceMaxAbsError: round12(maxAbsMatrixDiff(jac, fd)),
    linearization: lin,
    remainderInsideRadiusWithinTolerance: lin.remainderAtRadius <= M430_LINEARIZATION_TOLERANCE + 1e-12,
  };
  return { ...body, recordSha256: canonicalSha256(body) };
}

// ---------------------------------------------------------------------------
// Claim validation
// ---------------------------------------------------------------------------

export function validateTangentClaim(claim: unknown): { ok: boolean; rejectionCodes: string[] } {
  if (claim === null || typeof claim !== "object" || Array.isArray(claim)) return { ok: false, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] };
  const c = claim as Record<string, unknown>;
  const codes: string[] = [];
  if (c.virtualMaterialModel !== true) codes.push("REJECTED_VIRTUAL_MATERIAL_FLAG_MISSING");
  if (c.physicalSiliconRequired !== false) codes.push("REJECTED_PHYSICAL_SILICON_REQUIRED");
  if (c.virtualSiliconMode !== "SIMULATION_ONLY") codes.push("REJECTED_NOT_SIMULATION_ONLY");
  if (c.canOverrideCpuGate !== false) codes.push("REJECTED_CPU_GATE_OVERRIDE");
  if (c.evidenceOnly !== true) codes.push("REJECTED_NOT_EVIDENCE_ONLY");
  if (c.physicalTangentModulusMeasured === true || c.gpuMeasured === true || c.physicalMaterial === true) codes.push("REJECTED_PHYSICAL_HARDWARE_CLAIM");
  if (c.operatingPoint !== undefined && !isUnitVector(c.operatingPoint)) codes.push("REJECTED_OPERATING_POINT_OUT_OF_DOMAIN");
  if (c.tolerance !== undefined && !(typeof c.tolerance === "number" && c.tolerance > 0)) codes.push("REJECTED_NON_POSITIVE_TOLERANCE");
  return { ok: codes.length === 0, rejectionCodes: codes };
}

export function baseTangentClaim(): Record<string, unknown> {
  return {
    virtualMaterialModel: true,
    physicalSiliconRequired: false,
    virtualSiliconMode: "SIMULATION_ONLY",
    canOverrideCpuGate: false,
    evidenceOnly: true,
    operatingPoint: [0.45, 0.5, 0.4, 0.35, 0.3],
    tolerance: 1e-3,
  };
}

export interface M430AdversarialProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

export function runM430AdversarialProbes(): M430AdversarialProbeResult[] {
  const good = baseTangentClaim();
  const probes: Array<{ id: string; description: string; claim: unknown }> = [
    { id: "ADV430_1", description: "virtualMaterialModel omitted", claim: { ...good, virtualMaterialModel: undefined } },
    { id: "ADV430_2", description: "physicalSiliconRequired true", claim: { ...good, physicalSiliconRequired: true } },
    { id: "ADV430_3", description: "mode claimed live", claim: { ...good, virtualSiliconMode: "CPU_LIVE" } },
    { id: "ADV430_4", description: "canOverrideCpuGate true", claim: { ...good, canOverrideCpuGate: true } },
    { id: "ADV430_5", description: "evidenceOnly false", claim: { ...good, evidenceOnly: false } },
    { id: "ADV430_6", description: "physical tangent modulus measurement claimed", claim: { ...good, physicalTangentModulusMeasured: true } },
    { id: "ADV430_7", description: "GPU measurement claimed", claim: { ...good, gpuMeasured: true } },
    { id: "ADV430_8", description: "claimed as a physical material", claim: { ...good, physicalMaterial: true } },
    { id: "ADV430_9", description: "operating point outside [0, 1]^5", claim: { ...good, operatingPoint: [0.2, -0.1, 0.3, 0.4, 0.5] } },
    { id: "ADV430_10", description: "non-positive tolerance", claim: { ...good, tolerance: 0 } },
    { id: "ADV430_11", description: "null claim", claim: null },
  ];
  const out = probes.map((p) => {
    const v = validateTangentClaim(p.claim);
    return { probeId: p.id, description: p.description, rejectedFailClosed: !v.ok, rejectionCodes: v.rejectionCodes };
  });
  out.push({ probeId: "ADV430_0", description: "valid claim accepted (control)", rejectedFailClosed: validateTangentClaim(good).ok, rejectionCodes: [] });
  return out;
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M430Manifest {
  readonly contract: typeof M430_CONTRACT;
  readonly milestone: typeof M430_MILESTONE;
  readonly prPosition: typeof M430_PR_POSITION;
  readonly pass: typeof M430_PASS;
  readonly sequence: typeof M430_SEQUENCE;
  readonly operator: typeof M430_OPERATOR;
  readonly components: typeof M430_COMPONENTS;
  readonly newFiles: readonly string[];
  readonly control: M430Vector;
  readonly linearizationTolerance: number;
  readonly remainderNorm: "LINF";
  readonly perturbationDirectionCount: number;
  readonly sources: Readonly<{
    m388Contract: string;
    m373Contract: string;
    m373ObservationManifestSha256: string;
    m373ObservationManifestVerified: boolean;
    substrate: "CPU_LIVE";
    liveImported: true;
  }>;
  readonly records: readonly M430TangentRecord[];
  readonly recordCount: number;
  readonly maxFiniteDifferenceError: number;
  readonly analyticJacobianMatchesFiniteDifference: boolean;
  readonly allRemaindersInsideRadiusWithinTolerance: boolean;
  readonly minLinearizationRadius: number;
  readonly maxLinearizationRadius: number;
  readonly meanLinearizationRadius: number;
  readonly domainLimitedCount: number;
  readonly medianQuadraticRemainderRatio: number | null;
  readonly wallClockExcludedFromDigest: true;
  readonly adversarialProbes: readonly M430AdversarialProbeResult[];
  readonly adversarialAllRejected: boolean;
  readonly honesty: M430HonestyBlock;
  readonly honestyFooter: typeof M430_HONESTY_FOOTER;
  readonly m430LocalTangentModulusJacobianManifestSha256: string;
}

export function buildM430LocalTangentModulusJacobianManifest(): M430Manifest {
  const m373 = runM373ObservationAdapter();
  const gains = buildFoundryGainTable();
  const records: M430TangentRecord[] = [];
  for (const o of m373.observations) {
    for (const g of gains) {
      records.push(buildTangentRecord({ observationId: o.observationId, classId: o.classId as string, schedule: o.schedule as string, state: o.state as M430Vector }, g));
    }
  }
  const radii = records.map((r) => r.linearization.radius);
  const ratios = records.map((r) => r.linearization.quadraticRemainderRatio).filter((v): v is number => v !== null).sort((a, b) => a - b);
  const maxFd = Math.max(...records.map((r) => r.finiteDifferenceMaxAbsError));
  const probes = runM430AdversarialProbes();
  const body = {
    contract: M430_CONTRACT,
    milestone: M430_MILESTONE,
    prPosition: M430_PR_POSITION,
    pass: M430_PASS,
    sequence: M430_SEQUENCE,
    operator: M430_OPERATOR,
    components: M430_COMPONENTS,
    newFiles: M430_NEW_FILES,
    control: M430_CONTROL,
    linearizationTolerance: M430_LINEARIZATION_TOLERANCE,
    remainderNorm: "LINF" as const,
    perturbationDirectionCount: DIRECTIONS.length,
    sources: {
      m388Contract: M388_CONTRACT as string,
      m373Contract: M373_CONTRACT as string,
      m373ObservationManifestSha256: m373.m373ObservationManifestSha256,
      m373ObservationManifestVerified: verifyM373ObservationManifest(m373).ok,
      substrate: "CPU_LIVE" as const,
      liveImported: true as const,
    },
    records,
    recordCount: records.length,
    maxFiniteDifferenceError: round12(maxFd),
    analyticJacobianMatchesFiniteDifference: maxFd <= 1e-6,
    allRemaindersInsideRadiusWithinTolerance: records.every((r) => r.remainderInsideRadiusWithinTolerance),
    minLinearizationRadius: round12(Math.min(...radii)),
    maxLinearizationRadius: round12(Math.max(...radii)),
    meanLinearizationRadius: round12(radii.reduce((a, v) => a + v, 0) / radii.length),
    domainLimitedCount: records.filter((r) => r.linearization.limitedByDomainBoundary).length,
    medianQuadraticRemainderRatio: ratios.length > 0 ? ratios[Math.floor(ratios.length / 2)] : null,
    wallClockExcludedFromDigest: true as const,
    adversarialProbes: probes,
    adversarialAllRejected: probes.every((p) => p.rejectedFailClosed),
    honesty: M430_HONESTY,
    honestyFooter: M430_HONESTY_FOOTER,
  };
  return { ...body, m430LocalTangentModulusJacobianManifestSha256: canonicalSha256(body) };
}

export interface M430ManifestVerification {
  readonly verified: boolean;
  readonly rejectionCodes: readonly string[];
}

export function verifyM430Manifest(candidate: unknown): M430ManifestVerification {
  if (candidate === null || typeof candidate !== "object" || Array.isArray(candidate)) return { verified: false, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] };
  const c = candidate as Record<string, unknown>;
  const codes: string[] = [];
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(c)) if (k !== "m430LocalTangentModulusJacobianManifestSha256") body[k] = c[k];
  if (c.m430LocalTangentModulusJacobianManifestSha256 !== canonicalSha256(body)) codes.push("REJECTED_DIGEST_MISMATCH");
  if (c.contract !== M430_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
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
  if (c.analyticJacobianMatchesFiniteDifference !== true || c.allRemaindersInsideRadiusWithinTolerance !== true || c.adversarialAllRejected !== true) {
    codes.push("REJECTED_GATE_NOT_PASSED");
  }
  const recs = Array.isArray(c.records) ? (c.records as Array<Record<string, unknown>>) : [];
  if (recs.length !== 120 || recs.some((r) => r.substrate !== "CPU_LIVE")) codes.push("REJECTED_RECORD_INVARIANT_VIOLATION");
  const src = c.sources as Record<string, unknown> | undefined;
  if (!src || src.substrate !== "CPU_LIVE" || src.m373ObservationManifestVerified !== true) codes.push("REJECTED_SOURCE_NOT_VERIFIED_CPU_LIVE");
  return { verified: codes.length === 0, rejectionCodes: codes };
}
