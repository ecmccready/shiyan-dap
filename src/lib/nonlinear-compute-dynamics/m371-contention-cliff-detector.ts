/**
 * M371 Nonlinear Contention-Cliff & Bifurcation Detector
 * (aethel.nonlinear-compute-dynamics.m371-contention-cliff-detector/1).
 * PR 4 of 20 in the M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine
 * sequential additive rollout.
 *
 * Sweeps an offered-load parameter s in [0, 1] through the multiscale virtual chip dynamics
 *   dX/dt = F(X, U(s)) + K(X),   X = [C, M, B, L, P]
 * with deterministic fixed-step RK4, records the settled state at each load, and identifies
 * superlinear saturation thresholds ("contention cliffs") before any live run:
 *
 *   - MEMORY_BANDWIDTH_CLIFF          on memory pressure M and bandwidth occupancy B
 *   - INTERCONNECT_TAIL_LATENCY_CLIFF on latency ratio L
 *   - COORDINATION_OVERHEAD_KNEE      on power/energy + coordination proxy P
 *
 * Detection rule (deterministic, declared thresholds): along the load sweep, the forward
 * secant slope of a response is compared with the baseline slope over the first sweep
 * interval. A cliff is declared at the first load where the slope ratio exceeds
 * CLIFF_SLOPE_RATIO and the discrete curvature (second difference) is positive. The same
 * sweep on the linear baseline (coupling K removed) is reported alongside, so the nonlinear
 * contribution is visible rather than assumed.
 *
 * Each detected cliff yields an actionable safe operating envelope: the largest swept load
 * strictly before the earliest cliff, reduced by a declared safety margin.
 *
 * All outputs are SIMULATION_ONLY evidence (evidenceOnly: true, canOverrideCpuGate: false).
 * Model parameters are declared, not fitted to measurements. No hardware performance or
 * customer savings are claimed.
 *
 * Self-contained: imports only node:crypto (no dependency on unmerged sibling PRs).
 * Deterministic: no clock, no randomness.
 */
import { createHash } from "node:crypto";

export const M371_CONTRACT = "aethel.nonlinear-compute-dynamics.m371-contention-cliff-detector/1" as const;
export const M371_MILESTONE = "M371" as const;
export const M371_PR_POSITION = "PR 4 of 20" as const;
export const M371_SEQUENCE =
  "M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine Sequential Additive Rollout" as const;
export const M371_DYNAMICS_EQUATION = "dX/dt = F(X, U) + K(X)" as const;
export const M371_COEFFICIENT_PROVENANCE = "MODEL_PARAMETER_DECLARED_NOT_FITTED" as const;

export const M371_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/nonlinear-compute-dynamics/m371-contention-cliff-detector.ts",
  "scripts/check-m371-contention-cliff-detector.ts",
]);

export const M371_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export interface M371HonestyBlock {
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

export const M371_HONESTY: M371HonestyBlock = Object.freeze({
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
// Model (self-contained copy of the Pass 1 dynamics; declared parameters)
// ---------------------------------------------------------------------------

export const M371_DIMENSION = 5 as const;
export type M371Vector = readonly [number, number, number, number, number];
export type M371DynamicsMode = "NONLINEAR" | "LINEAR_BASELINE_NO_COUPLING";

export interface M371Parameters {
  readonly provenance: typeof M371_COEFFICIENT_PROVENANCE;
  readonly decay: M371Vector;
  readonly inflowBase: M371Vector;
  readonly inflowGain: M371Vector;
  readonly placementRelief: number;
  readonly selfContentionAlpha: M371Vector;
  readonly crossScaleBeta: readonly M371Vector[];
}

export const M371_PARAMETERS: M371Parameters = Object.freeze({
  provenance: M371_COEFFICIENT_PROVENANCE,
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

export const M371_ROUND_DECIMALS = 12;
export function roundModel(v: number): number {
  const f = 10 ** M371_ROUND_DECIMALS;
  const r = Math.round(v * f) / f;
  return Object.is(r, -0) ? 0 : r;
}
function roundVector(v: readonly number[]): M371Vector {
  return [roundModel(v[0]), roundModel(v[1]), roundModel(v[2]), roundModel(v[3]), roundModel(v[4])];
}
function vec(f: (i: number) => number): M371Vector {
  return [f(0), f(1), f(2), f(3), f(4)];
}

export interface M371SweepProfile {
  readonly profileId: string;
  readonly placement: number;
  readonly throttle: number;
  readonly batchingFactor: number;
  readonly prefetchFactor: number;
  readonly description: string;
}

/** Load s maps to controls: parallelism = s, batching and prefetch scale with s, placement and throttle fixed per profile. */
export function controlForLoad(profile: M371SweepProfile, s: number): M371Vector {
  return [s, Math.min(1, profile.batchingFactor * s), profile.placement, Math.min(1, profile.prefetchFactor * s), profile.throttle];
}

function inflow(u: M371Vector, p: M371Parameters): M371Vector {
  const uPar = u[0];
  const uBatch = u[1];
  const uPlace = u[2];
  const uPref = u[3];
  const uThr = u[4];
  return [
    p.inflowBase[0] + p.inflowGain[0] * uPar,
    p.inflowBase[1] + p.inflowGain[1] * uBatch,
    p.inflowBase[2] + p.inflowGain[2] * uPref,
    Math.max(0, p.inflowBase[3] + p.inflowGain[3] * uPar - p.placementRelief * uPlace),
    Math.max(0, p.inflowBase[4] + p.inflowGain[4] * uPar * (1 - 0.5 * uThr)),
  ];
}

export function dynamics(x: M371Vector, u: M371Vector, mode: M371DynamicsMode, p: M371Parameters = M371_PARAMETERS): M371Vector {
  const inf = inflow(u, p);
  return vec((i) => {
    const drift = -p.decay[i] * x[i] + inf[i] * (1 - x[i]);
    if (mode === "LINEAR_BASELINE_NO_COUPLING") return drift;
    let core = p.selfContentionAlpha[i] * x[i] * x[i];
    for (let j = 0; j < 5; j++) if (j !== i) core += p.crossScaleBeta[i][j] * x[i] * x[j];
    return drift + (1 - x[i]) * core;
  });
}

function rk4Step(x: M371Vector, u: M371Vector, h: number, mode: M371DynamicsMode): M371Vector {
  const k1 = dynamics(x, u, mode);
  const k2 = dynamics(vec((i) => x[i] + (h / 2) * k1[i]), u, mode);
  const k3 = dynamics(vec((i) => x[i] + (h / 2) * k2[i]), u, mode);
  const k4 = dynamics(vec((i) => x[i] + h * k3[i]), u, mode);
  return vec((i) => x[i] + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}

export const M371_STEP_SIZE = 0.01;
export const M371_SETTLE_STEPS = 3000;

export interface M371SettledPoint {
  readonly load: number;
  readonly settledState: M371Vector;
  readonly residualDerivativeNorm: number;
  readonly settled: boolean;
  readonly inUnitBox: boolean;
}

/** Integrates from the previous settled state (continuation) to the settled state at load s. */
export function settleAtLoad(x0: M371Vector, profile: M371SweepProfile, s: number, mode: M371DynamicsMode): M371SettledPoint {
  const u = controlForLoad(profile, s);
  let x = x0;
  let inBox = x.every((c) => c >= -1e-12 && c <= 1 + 1e-12);
  for (let n = 0; n < M371_SETTLE_STEPS; n++) {
    x = rk4Step(x, u, M371_STEP_SIZE, mode);
    if (!x.every((c) => Number.isFinite(c) && c >= -1e-12 && c <= 1 + 1e-12)) inBox = false;
  }
  const d = dynamics(x, u, mode);
  const dn = Math.sqrt(d.reduce((a, c) => a + c * c, 0));
  return { load: roundModel(s), settledState: roundVector(x), residualDerivativeNorm: roundModel(dn), settled: dn < 1e-6, inUnitBox: inBox };
}

// ---------------------------------------------------------------------------
// Sweep and cliff detection
// ---------------------------------------------------------------------------

export const M371_LOAD_SWEEP: readonly number[] = Object.freeze(
  Array.from({ length: 21 }, (_, i) => roundModel(i * 0.05)),
);
export const M371_CLIFF_SLOPE_RATIO = 1.5;
export const M371_SAFETY_MARGIN = 0.05;

export type M371CliffKind = "MEMORY_BANDWIDTH_CLIFF" | "INTERCONNECT_TAIL_LATENCY_CLIFF" | "COORDINATION_OVERHEAD_KNEE";

export interface M371ResponseDefinition {
  readonly responseId: string;
  readonly cliffKind: M371CliffKind;
  readonly formula: string;
  readonly rationale: string;
}

/**
 * Contention responses are queueing-style amplification proxies computed from the settled
 * state: a pressure divided by the remaining free capacity of the resources it contends for.
 * As free capacity shrinks, the proxy grows faster than linearly even when the raw state
 * components saturate concavely.
 */
export const M371_RESPONSES: readonly M371ResponseDefinition[] = Object.freeze([
  {
    responseId: "memory-bandwidth-amplification",
    cliffKind: "MEMORY_BANDWIDTH_CLIFF",
    formula: "((M + B) / 2) / ((1 - M) * (1 - B))",
    rationale: "Mean memory/bandwidth pressure amplified by remaining free memory and bandwidth capacity.",
  },
  {
    responseId: "interconnect-tail-latency-amplification",
    cliffKind: "INTERCONNECT_TAIL_LATENCY_CLIFF",
    formula: "L / ((1 - B) * (1 - M))",
    rationale: "Latency ratio amplified by remaining free bandwidth and memory capacity (tail-latency blowup proxy).",
  },
  {
    responseId: "coordination-overhead-amplification",
    cliffKind: "COORDINATION_OVERHEAD_KNEE",
    formula: "P / ((1 - L) * (1 - B))",
    rationale: "Energy/coordination proxy amplified by remaining latency headroom and bandwidth capacity.",
  },
]);

export function responseValue(responseId: string, x: M371Vector): number {
  const [, m, b, l, pw] = x;
  if (responseId === "memory-bandwidth-amplification") return ((m + b) / 2) / ((1 - m) * (1 - b));
  if (responseId === "interconnect-tail-latency-amplification") return l / ((1 - b) * (1 - m));
  if (responseId === "coordination-overhead-amplification") return pw / ((1 - l) * (1 - b));
  throw new Error("unknown response " + responseId);
}

export interface M371SlopeSample {
  readonly fromLoad: number;
  readonly toLoad: number;
  readonly secantSlope: number;
  readonly slopeRatioToBaseline: number;
  readonly secondDifference: number;
  readonly cliffCriterionMet: boolean;
}

export interface M371CliffDetection {
  readonly responseId: string;
  readonly cliffKind: M371CliffKind;
  readonly mode: M371DynamicsMode;
  readonly responseValues: readonly number[];
  readonly slopes: readonly M371SlopeSample[];
  readonly baselineSlope: number;
  readonly cliffDetected: boolean;
  readonly cliffLoad: number | null;
  readonly cliffSlopeRatio: number | null;
  readonly maxSlopeRatio: number;
  readonly detectionRule: string;
}

export function detectCliff(
  response: M371ResponseDefinition,
  loads: readonly number[],
  points: readonly M371SettledPoint[],
  mode: M371DynamicsMode,
): M371CliffDetection {
  const values = points.map((p) => responseValue(response.responseId, p.settledState));
  const slopes: number[] = [];
  for (let i = 0; i + 1 < loads.length; i++) slopes.push((values[i + 1] - values[i]) / (loads[i + 1] - loads[i]));
  const baseline = slopes[0];
  const samples: M371SlopeSample[] = slopes.map((sl, i) => {
    const ratio = baseline !== 0 ? sl / baseline : 0;
    const second = i + 1 < slopes.length ? slopes[i + 1] - sl : 0;
    const met = i >= 1 && ratio > M371_CLIFF_SLOPE_RATIO && second > 0;
    return {
      fromLoad: loads[i],
      toLoad: loads[i + 1],
      secantSlope: roundModel(sl),
      slopeRatioToBaseline: roundModel(ratio),
      secondDifference: roundModel(second),
      cliffCriterionMet: met,
    };
  });
  const first = samples.find((s) => s.cliffCriterionMet);
  return {
    responseId: response.responseId,
    cliffKind: response.cliffKind,
    mode,
    responseValues: values.map(roundModel),
    slopes: samples,
    baselineSlope: roundModel(baseline),
    cliffDetected: first !== undefined,
    cliffLoad: first ? first.fromLoad : null,
    cliffSlopeRatio: first ? first.slopeRatioToBaseline : null,
    maxSlopeRatio: roundModel(Math.max(...samples.map((s) => s.slopeRatioToBaseline))),
    detectionRule:
      "first interval i >= 1 where secant slope / baseline slope > " + M371_CLIFF_SLOPE_RATIO + " and next-minus-current slope > 0; cliffLoad = start load of that interval",
  };
}

export interface M371SafeOperatingEnvelope {
  readonly profileId: string;
  readonly earliestCliffLoad: number | null;
  readonly earliestCliffKinds: readonly M371CliffKind[];
  readonly lastSafeSweptLoad: number;
  readonly recommendedMaxLoad: number;
  readonly safetyMargin: number;
  readonly envelopeStatus: "SAFE_ENVELOPE_IDENTIFIED" | "NO_CLIFF_DETECTED_IN_SWEEP";
  readonly guidance: string;
  readonly mode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly requiresCpuLiveReverification: true;
}

export interface M371ProfileResult {
  readonly profile: M371SweepProfile;
  readonly loads: readonly number[];
  readonly nonlinearSweep: readonly M371SettledPoint[];
  readonly linearBaselineSweep: readonly M371SettledPoint[];
  readonly allPointsSettled: boolean;
  readonly allPointsInUnitBox: boolean;
  readonly nonlinearDetections: readonly M371CliffDetection[];
  readonly linearBaselineDetections: readonly M371CliffDetection[];
  readonly nonlinearCliffCount: number;
  readonly linearBaselineCliffCount: number;
  readonly safeOperatingEnvelope: M371SafeOperatingEnvelope;
  readonly profileSha256: string;
}

export const M371_PROFILES: readonly M371SweepProfile[] = Object.freeze([
  {
    profileId: "balanced-placement",
    placement: 0.6,
    throttle: 0.2,
    batchingFactor: 1,
    prefetchFactor: 1,
    description: "Load sweep with moderate placement quality and light throttling.",
  },
  {
    profileId: "poor-placement",
    placement: 0.1,
    throttle: 0.1,
    batchingFactor: 1,
    prefetchFactor: 1,
    description: "Load sweep with poor placement quality, stressing interconnect latency.",
  },
  {
    profileId: "memory-heavy",
    placement: 0.5,
    throttle: 0.2,
    batchingFactor: 1,
    prefetchFactor: 1,
    description: "Load sweep with batching and prefetch tracking offered load.",
  },
]);

function sweep(profile: M371SweepProfile, mode: M371DynamicsMode): M371SettledPoint[] {
  const pts: M371SettledPoint[] = [];
  let x: M371Vector = [0.05, 0.05, 0.04, 0.02, 0.08];
  for (const s of M371_LOAD_SWEEP) {
    const p = settleAtLoad(x, profile, s, mode);
    pts.push(p);
    x = p.settledState;
  }
  return pts;
}

export function analyzeM371Profile(profile: M371SweepProfile): M371ProfileResult {
  const loads = M371_LOAD_SWEEP;
  const nl = sweep(profile, "NONLINEAR");
  const lb = sweep(profile, "LINEAR_BASELINE_NO_COUPLING");
  const nlDet = M371_RESPONSES.map((r) => detectCliff(r, loads, nl, "NONLINEAR"));
  const lbDet = M371_RESPONSES.map((r) => detectCliff(r, loads, lb, "LINEAR_BASELINE_NO_COUPLING"));
  const cliffLoads = nlDet.filter((d) => d.cliffLoad !== null).map((d) => d.cliffLoad as number);
  const earliest = cliffLoads.length > 0 ? Math.min(...cliffLoads) : null;
  const kinds = [...new Set(nlDet.filter((d) => d.cliffLoad === earliest && earliest !== null).map((d) => d.cliffKind))].sort();
  let lastSafe: number;
  if (earliest === null) {
    lastSafe = loads[loads.length - 1];
  } else {
    const before = loads.filter((l) => l < earliest);
    lastSafe = before.length > 0 ? before[before.length - 1] : 0;
  }
  const recommended = Math.max(0, roundModel(lastSafe - (earliest === null ? 0 : M371_SAFETY_MARGIN)));
  const envelope: M371SafeOperatingEnvelope = {
    profileId: profile.profileId,
    earliestCliffLoad: earliest,
    earliestCliffKinds: kinds,
    lastSafeSweptLoad: lastSafe,
    recommendedMaxLoad: recommended,
    safetyMargin: M371_SAFETY_MARGIN,
    envelopeStatus: earliest === null ? "NO_CLIFF_DETECTED_IN_SWEEP" : "SAFE_ENVELOPE_IDENTIFIED",
    guidance:
      earliest === null
        ? "No superlinear contention cliff met the declared criterion across the swept loads; confirm on CPU_LIVE before relying on this envelope."
        : "Keep offered load at or below " + recommended + " (model units) to stay clear of the earliest simulated contention cliff at load " + earliest + "; re-verify on CPU_LIVE before any customer-facing claim.",
    mode: "SIMULATION_ONLY",
    evidenceOnly: true,
    canOverrideCpuGate: false,
    requiresCpuLiveReverification: true,
  };
  const body = {
    profile,
    loads,
    nonlinearSweep: nl,
    linearBaselineSweep: lb,
    allPointsSettled: [...nl, ...lb].every((p) => p.settled),
    allPointsInUnitBox: [...nl, ...lb].every((p) => p.inUnitBox),
    nonlinearDetections: nlDet,
    linearBaselineDetections: lbDet,
    nonlinearCliffCount: nlDet.filter((d) => d.cliffDetected).length,
    linearBaselineCliffCount: lbDet.filter((d) => d.cliffDetected).length,
    safeOperatingEnvelope: envelope,
  };
  return { ...body, profileSha256: canonicalSha256(body) };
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
const DIGEST_FIELD = "m371ContentionCliffDetectorManifestSha256";

// ---------------------------------------------------------------------------
// Manifest, probes, validator
// ---------------------------------------------------------------------------

export interface M371AdversarialProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface M371Manifest {
  readonly contract: typeof M371_CONTRACT;
  readonly milestone: typeof M371_MILESTONE;
  readonly prPosition: typeof M371_PR_POSITION;
  readonly sequence: typeof M371_SEQUENCE;
  readonly dynamicsEquation: typeof M371_DYNAMICS_EQUATION;
  readonly newFiles: readonly string[];
  readonly parameters: M371Parameters;
  readonly loadSweep: readonly number[];
  readonly cliffSlopeRatioThreshold: number;
  readonly safetyMargin: number;
  readonly responses: readonly M371ResponseDefinition[];
  readonly profiles: readonly M371ProfileResult[];
  readonly profileCount: number;
  readonly allPointsSettled: boolean;
  readonly allPointsInUnitBox: boolean;
  readonly profilesWithSafeEnvelope: number;
  readonly repeatBuildByteIdentical?: boolean;
  readonly adversarialProbes?: readonly M371AdversarialProbeResult[];
  readonly adversarialProbeCount?: number;
  readonly adversarialProbesRejectedCount?: number;
  readonly allAdversarialProbesRejectedFailClosed?: boolean;
  readonly detectionRunsBeforeLiveExecution: true;
  readonly executesLiveWorkloads: false;
  readonly mode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly honesty: M371HonestyBlock;
  readonly honestyFooter: typeof M371_HONESTY_FOOTER;
  readonly m371ContentionCliffDetectorManifestSha256: string;
}

function buildM371Core() {
  const profiles = M371_PROFILES.map((p) => analyzeM371Profile(p));
  return {
    contract: M371_CONTRACT,
    milestone: M371_MILESTONE,
    prPosition: M371_PR_POSITION,
    sequence: M371_SEQUENCE,
    dynamicsEquation: M371_DYNAMICS_EQUATION,
    newFiles: M371_NEW_FILES,
    parameters: M371_PARAMETERS,
    loadSweep: M371_LOAD_SWEEP,
    cliffSlopeRatioThreshold: M371_CLIFF_SLOPE_RATIO,
    safetyMargin: M371_SAFETY_MARGIN,
    responses: M371_RESPONSES,
    profiles,
    profileCount: profiles.length,
    allPointsSettled: profiles.every((p) => p.allPointsSettled),
    allPointsInUnitBox: profiles.every((p) => p.allPointsInUnitBox),
    profilesWithSafeEnvelope: profiles.filter((p) => p.safeOperatingEnvelope.envelopeStatus === "SAFE_ENVELOPE_IDENTIFIED").length,
    detectionRunsBeforeLiveExecution: true as const,
    executesLiveWorkloads: false as const,
    mode: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    honesty: M371_HONESTY,
    honestyFooter: M371_HONESTY_FOOTER,
  };
}

function buildCoreSealedForProbes(): Record<string, unknown> {
  const core = buildM371Core();
  return { ...core, [DIGEST_FIELD]: canonicalSha256(core) };
}

export function runM371AdversarialProbes(): readonly M371AdversarialProbeResult[] {
  const results: M371AdversarialProbeResult[] = [];
  const core = buildCoreSealedForProbes();
  const tamper = (id: string, description: string, mutate: (m: Record<string, unknown>) => void, resealAfter: boolean): void => {
    const m = JSON.parse(JSON.stringify(core)) as Record<string, unknown>;
    mutate(m);
    if (resealAfter) {
      const body: Record<string, unknown> = {};
      for (const k of Object.keys(m)) if (k !== DIGEST_FIELD) body[k] = m[k];
      m[DIGEST_FIELD] = canonicalSha256(body);
    }
    const v = verifyM371Manifest(m);
    results.push({ probeId: id, description, rejectedFailClosed: v.verified === false, rejectionCodes: v.verified ? [] : v.rejectionCodes });
  };
  const prof = (m: Record<string, unknown>, i: number): Record<string, unknown> => (m.profiles as Record<string, unknown>[])[i];
  tamper("T01", "mutated manifest digest", (m) => {
    m[DIGEST_FIELD] = "b".repeat(64);
  }, false);
  tamper("T02", "missing manifest digest", (m) => {
    delete m[DIGEST_FIELD];
  }, false);
  tamper("T03", "uppercase manifest digest", (m) => {
    m[DIGEST_FIELD] = String(m[DIGEST_FIELD]).toUpperCase();
  }, false);
  tamper("T04", "flipped canOverrideCpuGate", (m) => {
    (m.honesty as Record<string, unknown>).canOverrideCpuGate = true;
  }, false);
  tamper("T05", "flipped canOverrideCpuGate with recomputed digest", (m) => {
    (m.honesty as Record<string, unknown>).canOverrideCpuGate = true;
  }, true);
  tamper("T06", "top-level canOverrideCpuGate flipped with recomputed digest", (m) => {
    m.canOverrideCpuGate = true;
  }, true);
  tamper("T07", "evidenceOnly flipped with recomputed digest", (m) => {
    m.evidenceOnly = false;
  }, true);
  tamper("T08", "mode changed to live with recomputed digest", (m) => {
    m.mode = "CPU_LIVE";
  }, true);
  tamper("T09", "virtual silicon marked live with recomputed digest", (m) => {
    (m.honesty as Record<string, unknown>).virtualSiliconMode = "LIVE";
  }, true);
  tamper("T10", "acquisition gate unlocked with recomputed digest", (m) => {
    (m.honesty as Record<string, unknown>).acquisitionGate = "UNLOCKED";
  }, true);
  tamper("T11", "customer savings marked measured with recomputed digest", (m) => {
    (m.honesty as Record<string, unknown>).customerSavingsStatus = "MEASURED";
  }, true);
  tamper("T12", "physical board claimed available with recomputed digest", (m) => {
    (m.honesty as Record<string, unknown>).physicalBoardStatus = "available";
  }, true);
  tamper("T13", "substrate mode changed to GPU with recomputed digest", (m) => {
    (m.honesty as Record<string, unknown>).substrateMode = "GPU_LIVE";
  }, true);
  tamper("T14", "envelope recommended load raised and re-sealed", (m) => {
    const env = prof(m, 0).safeOperatingEnvelope as Record<string, unknown>;
    env.recommendedMaxLoad = Number(env.recommendedMaxLoad) + 0.25;
  }, true);
  tamper("T15", "envelope marked not requiring CPU_LIVE re-verification and re-sealed", (m) => {
    (prof(m, 0).safeOperatingEnvelope as Record<string, unknown>).requiresCpuLiveReverification = false;
  }, true);
  tamper("T16", "cliff load tampered after sealing", (m) => {
    ((prof(m, 1).nonlinearDetections as Record<string, unknown>[])[0]).cliffLoad = 0.99;
  }, false);
  tamper("T17", "settled state tampered and re-sealed", (m) => {
    ((prof(m, 2).nonlinearSweep as Record<string, unknown>[])[10]).settledState = [0, 0, 0, 0, 0];
  }, true);
  tamper("T18", "slope threshold loosened and re-sealed", (m) => {
    m.cliffSlopeRatioThreshold = 0.1;
  }, true);
  tamper("T19", "claims live execution and re-sealed", (m) => {
    m.executesLiveWorkloads = true;
  }, true);
  tamper("T20", "contract swapped and re-sealed", (m) => {
    m.contract = "aethel.other/1";
  }, true);
  for (const [id, bad] of [["T21", null], ["T22", "manifest"], ["T23", 3], ["T24", []]] as const) {
    const v = verifyM371Manifest(bad);
    results.push({ probeId: id, description: "malformed manifest " + JSON.stringify(bad), rejectedFailClosed: v.verified === false, rejectionCodes: v.verified ? [] : v.rejectionCodes });
  }
  return results;
}

export function buildM371ContentionCliffDetectorManifest(): M371Manifest {
  const core = buildM371Core();
  const probes = runM371AdversarialProbes();
  const rejected = probes.filter((p) => p.rejectedFailClosed).length;
  const payload = {
    ...core,
    adversarialProbes: probes,
    adversarialProbeCount: probes.length,
    adversarialProbesRejectedCount: rejected,
    allAdversarialProbesRejectedFailClosed: probes.length >= 20 && rejected === probes.length,
  };
  return { ...payload, m371ContentionCliffDetectorManifestSha256: canonicalSha256(payload) };
}

export type M371ManifestVerification =
  | { readonly verified: true; readonly decision: "VERIFIED"; readonly rejectionCodes: readonly [] }
  | { readonly verified: false; readonly decision: "REJECTED_FAIL_CLOSED"; readonly rejectionCodes: readonly string[] };

/** Fail-closed manifest validator: recomputes the digest, re-checks honesty invariants and binds content to a deterministic rebuild. */
export function verifyM371Manifest(candidate: unknown): M371ManifestVerification {
  const codes: string[] = [];
  if (!isRecord(candidate)) return { verified: false, decision: "REJECTED_FAIL_CLOSED", rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const digest = candidate[DIGEST_FIELD];
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(candidate)) if (k !== DIGEST_FIELD) body[k] = candidate[k];
  if (typeof digest !== "string" || !HEX64.test(digest)) codes.push("REJECTED_MANIFEST_DIGEST_MISSING_OR_MALFORMED");
  else if (digest !== canonicalSha256(body)) codes.push("REJECTED_MANIFEST_DIGEST_MISMATCH");
  if (candidate.contract !== M371_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  const h = candidate.honesty;
  if (!isRecord(h) || canonicalJson(h) !== canonicalJson(M371_HONESTY)) codes.push("REJECTED_HONESTY_INVARIANT_VIOLATION");
  if (candidate.mode !== "SIMULATION_ONLY") codes.push("REJECTED_MODE_NOT_SIMULATION_ONLY");
  if (candidate.evidenceOnly !== true) codes.push("REJECTED_EVIDENCE_ONLY_REQUIRED");
  if (candidate.canOverrideCpuGate !== false) codes.push("REJECTED_VIRTUAL_SILICON_OVERRIDE_FORBIDDEN");
  if (candidate.executesLiveWorkloads !== false) codes.push("REJECTED_LIVE_EXECUTION_CLAIM");
  if ("adversarialProbes" in candidate && candidate.allAdversarialProbesRejectedFailClosed !== true) {
    codes.push("REJECTED_ADVERSARIAL_PROBE_NOT_REJECTED");
  }
  if (codes.length === 0) {
    const expected: Record<string, unknown> = "adversarialProbes" in candidate
      ? (buildM371ContentionCliffDetectorManifest() as unknown as Record<string, unknown>)
      : buildCoreSealedForProbes();
    const expectedBody: Record<string, unknown> = {};
    for (const k of Object.keys(expected)) if (k !== DIGEST_FIELD) expectedBody[k] = expected[k];
    if (canonicalJson(body) !== canonicalJson(expectedBody)) codes.push("REJECTED_MANIFEST_NOT_CANONICAL");
  }
  if (codes.length > 0) return { verified: false, decision: "REJECTED_FAIL_CLOSED", rejectionCodes: [...new Set(codes)].sort() };
  return { verified: true, decision: "VERIFIED", rejectionCodes: [] };
}
