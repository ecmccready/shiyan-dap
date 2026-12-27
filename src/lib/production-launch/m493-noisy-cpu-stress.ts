/**
 * M493: Deterministic Multi-Tenant Noisy-CPU & Unseen-Workload-Mix Stress Suite.
 *
 * M491-M510 Production-Grade Extrapolation Closure, Pilot Evaluation Kit, Telemetry & /evaluate UX,
 * Pass 1, PR 3 of 5 (M491-M495).
 *
 * Evaluates Equivalent-Linear + Log-Tail (M491) against Pure Linear and Global Nonlinear under:
 *   1. MULTI_TENANT_CONTENTION_JITTER: seeded bounded contention noise at +/-5%, +/-10%, +/-15%
 *      on held-out CPU_LIVE probes (SHA-256 seeded, fully deterministic).
 *   2. UNSEEN_CROSS_CLASS_MIX: cross-class workload mixes whose weights were not used in M449,
 *      with unseen cross-class contention coupling.
 * Reports per-regime and per-tier RMSE, Kendall tau-b ranking stability (predicted vs noisy/mixed
 * reference ordering), and honest PROMOTED vs NOT_PROMOTED verdicts. A scope is PROMOTED only when
 * Equivalent-Linear + Log-Tail strictly beats BOTH Pure Linear and Global Nonlinear on RMSE; every
 * non-win is preserved in learningEvidence.
 *
 * Strictly SIMULATION_ONLY, evidenceOnly: true, canOverrideCpuGate: false.
 */
import { createHash } from "node:crypto";
import type { BenchmarkClassId } from "../production-execution/blackwell-reference-suite";
import {
  calibrateEquivalentLinear,
  EL_CLASS_IDS,
  HONESTY_POSTURE,
  isRecord,
  M433_HONESTY_FOOTER,
  PREDICTION_FLOOR,
  rmseOf,
  round12,
  sha256Json,
  type Knot,
} from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import {
  buildAllTailModels,
  predictLogTailEquivalentLinear,
  runM491LogTailExtrapolator,
} from "./m491-log-tail-extrapolator";

export const M493_CONTRACT = "aethel.production-launch.m493-noisy-cpu-multitenant-stress/1" as const;
export const M493_MILESTONE = "M493" as const;
export const M493_SEQUENCE =
  "M491-M510 Production-Grade Extrapolation Closure, Pilot Evaluation Kit, Telemetry & /evaluate UX" as const;
export const M493_PASS = "PASS_1_LOG_TAIL_EXTRAPOLATION_NOISY_CPU_CONFIDENCE_GATE" as const;
export const M493_HONESTY_FOOTER = M433_HONESTY_FOOTER;

export type M493RegimeId = "MULTI_TENANT_CONTENTION_JITTER" | "UNSEEN_CROSS_CLASS_MIX";
export type M493PromotionStatus = "PROMOTED" | "NOT_PROMOTED";

export const M493_CONTENTION_TIERS = Object.freeze([
  Object.freeze({ tierId: "CONTENTION_5PCT", amplitude: 0.05 }),
  Object.freeze({ tierId: "CONTENTION_10PCT", amplitude: 0.1 }),
  Object.freeze({ tierId: "CONTENTION_15PCT", amplitude: 0.15 }),
]);

interface LinFit {
  readonly slope: number;
  readonly intercept: number;
}

export interface M493ProbeRow {
  readonly probeId: string;
  readonly regimeId: M493RegimeId;
  readonly tierOrMix: string;
  readonly classOrMix: string;
  readonly referenceCostRatio: number;
  readonly logTailPredicted: number;
  readonly pureLinearPredicted: number;
  readonly globalNonlinearPredicted: number;
}

export interface M493ScopeSummary {
  readonly scopeId: string;
  readonly regimeId: M493RegimeId;
  readonly probeCount: number;
  readonly logTailRmse: number;
  readonly pureLinearRmse: number;
  readonly globalNonlinearRmse: number;
  readonly logTailKendallTauB: number;
  readonly pureLinearKendallTauB: number;
  readonly globalNonlinearKendallTauB: number;
  readonly logTailBeatsPureLinear: boolean;
  readonly logTailBeatsGlobalNonlinear: boolean;
  readonly promotion: M493PromotionStatus;
  readonly promotionReason: string;
}

export interface M493LearningEvidence {
  readonly scopeId: string;
  readonly status: "NOT_PROMOTED";
  readonly logTailRmse: number;
  readonly pureLinearRmse: number;
  readonly globalNonlinearRmse: number;
  readonly reason: string;
}

export interface M493NoisyCpuManifest {
  readonly contract: typeof M493_CONTRACT;
  readonly milestone: typeof M493_MILESTONE;
  readonly sequence: typeof M493_SEQUENCE;
  readonly pass: typeof M493_PASS;
  readonly sourceAnchors: Readonly<{ calibrationDigestSha256: string; m491ManifestSha256: string }>;
  readonly contentionTiers: typeof M493_CONTENTION_TIERS;
  readonly totalProbeCount: number;
  readonly regimes: readonly M493ScopeSummary[];
  readonly contentionTierSummaries: readonly M493ScopeSummary[];
  readonly deterministicAcrossRuns: boolean;
  readonly promotedScopes: readonly string[];
  readonly notPromotedScopes: readonly string[];
  readonly learningEvidence: readonly M493LearningEvidence[];
  readonly rows: readonly M493ProbeRow[];
  readonly disclosures: readonly string[];
  readonly honesty: Readonly<{
    liveExecutionSubstrate: "CPU_LIVE";
    modelMode: "SIMULATION_ONLY";
    evidenceOnly: true;
    canOverrideCpuGate: false;
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    acquisitionGate: "LOCKED (0 of 5)";
    physicalBoardStatus: "needs real board";
  }>;
  readonly honestyFooter: typeof M493_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m493NoisyCpuManifestSha256: string;
}

export interface M493Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

function fitOls(xs: readonly number[], ys: readonly number[]): LinFit {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) * (xs[i] - mx);
  }
  const slope = den === 0 ? 0 : num / den;
  return { slope, intercept: my - slope * mx };
}

function fitBaselines(knots: readonly Knot[]): { lin: LinFit; nl: LinFit } {
  const xs = knots.map((k) => k.surface);
  return {
    lin: fitOls(xs, knots.map((k) => k.costRatio)),
    nl: fitOls(xs, knots.map((k) => Math.log(Math.max(PREDICTION_FLOOR, k.costRatio)))),
  };
}

function seededUnit(seed: string): number {
  const d = createHash("sha256").update(seed, "utf8").digest();
  return (d.readUInt32BE(0) / 0xffffffff) * 2 - 1;
}

/** Kendall tau-b between two paired score vectors. */
export function kendallTauB(x: readonly number[], y: readonly number[]): number {
  const n = x.length;
  let concordant = 0;
  let discordant = 0;
  let tiesX = 0;
  let tiesY = 0;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const dx = Math.sign(x[i] - x[j]);
      const dy = Math.sign(y[i] - y[j]);
      if (dx === 0 && dy === 0) continue;
      if (dx === 0) tiesX += 1;
      else if (dy === 0) tiesY += 1;
      else if (dx === dy) concordant += 1;
      else discordant += 1;
    }
  }
  const denom = Math.sqrt((concordant + discordant + tiesX) * (concordant + discordant + tiesY));
  return denom === 0 ? 0 : (concordant - discordant) / denom;
}

function summarize(scopeId: string, regimeId: M493RegimeId, rows: readonly M493ProbeRow[]): M493ScopeSummary {
  const ref = rows.map((r) => r.referenceCostRatio);
  const lt = round12(rmseOf(rows.map((r) => r.logTailPredicted - r.referenceCostRatio)));
  const lin = round12(rmseOf(rows.map((r) => r.pureLinearPredicted - r.referenceCostRatio)));
  const nl = round12(rmseOf(rows.map((r) => r.globalNonlinearPredicted - r.referenceCostRatio)));
  const beatsL = lt < lin;
  const beatsN = lt < nl;
  const promotion: M493PromotionStatus = beatsL && beatsN ? "PROMOTED" : "NOT_PROMOTED";
  const failed: string[] = [];
  if (!beatsL) failed.push("Pure Linear (" + String(lin) + ")");
  if (!beatsN) failed.push("Global Nonlinear (" + String(nl) + ")");
  return Object.freeze({
    scopeId,
    regimeId,
    probeCount: rows.length,
    logTailRmse: lt,
    pureLinearRmse: lin,
    globalNonlinearRmse: nl,
    logTailKendallTauB: round12(kendallTauB(rows.map((r) => r.logTailPredicted), ref)),
    pureLinearKendallTauB: round12(kendallTauB(rows.map((r) => r.pureLinearPredicted), ref)),
    globalNonlinearKendallTauB: round12(kendallTauB(rows.map((r) => r.globalNonlinearPredicted), ref)),
    logTailBeatsPureLinear: beatsL,
    logTailBeatsGlobalNonlinear: beatsN,
    promotion,
    promotionReason:
      promotion === "PROMOTED"
        ? "Equivalent-Linear + Log-Tail RMSE (" + String(lt) + ") strictly beat both Pure Linear (" + String(lin) + ") and Global Nonlinear (" + String(nl) + ")"
        : "Equivalent-Linear + Log-Tail RMSE (" + String(lt) + ") did not strictly beat " + failed.join(" and ") + "; preserved honestly in learningEvidence",
  });
}

const UNSEEN_MIXES: readonly { id: string; probeIdx: number; weights: Readonly<Record<BenchmarkClassId, number>> }[] = [
  { id: "TAIL_LATENCY_HEAVY", probeIdx: 1, weights: { "matrix-mult": 0.15, "memory-hierarchy": 0.35, "interconnect-network": 0.35, "llm-inference-runtime": 0.15 } },
  { id: "PREFILL_COMPUTE_MIX", probeIdx: 2, weights: { "matrix-mult": 0.45, "memory-hierarchy": 0.10, "interconnect-network": 0.10, "llm-inference-runtime": 0.35 } },
  { id: "SHUFFLE_MEMORY_MIX", probeIdx: 3, weights: { "matrix-mult": 0.05, "memory-hierarchy": 0.50, "interconnect-network": 0.35, "llm-inference-runtime": 0.10 } },
  { id: "DECODE_FABRIC_MIX", probeIdx: 0, weights: { "matrix-mult": 0.05, "memory-hierarchy": 0.20, "interconnect-network": 0.30, "llm-inference-runtime": 0.45 } },
  { id: "SKEWED_COMPUTE_MEMORY", probeIdx: 4, weights: { "matrix-mult": 0.40, "memory-hierarchy": 0.40, "interconnect-network": 0.10, "llm-inference-runtime": 0.10 } },
  { id: "UNIFORM_UNSEEN_PHASE", probeIdx: 2, weights: { "matrix-mult": 0.25, "memory-hierarchy": 0.25, "interconnect-network": 0.25, "llm-inference-runtime": 0.25 } },
];

function buildRows(): readonly M493ProbeRow[] {
  const cal = calibrateEquivalentLinear();
  const models = buildAllTailModels(cal);
  const fits = new Map<BenchmarkClassId, { lin: LinFit; nl: LinFit }>();
  for (const c of cal.classes) fits.set(c.classId, fitBaselines(c.knots));
  const modelOf = (cid: BenchmarkClassId) => {
    const m = models.find((x) => x.classId === cid);
    if (!m) throw new Error("M493: missing tail model " + cid);
    return m;
  };
  const fitOf = (cid: BenchmarkClassId) => {
    const f = fits.get(cid);
    if (!f) throw new Error("M493: missing baseline fit " + cid);
    return f;
  };
  const lin = (cid: BenchmarkClassId, s: number): number => {
    const f = fitOf(cid).lin;
    return Math.max(PREDICTION_FLOOR, f.intercept + f.slope * s);
  };
  const nl = (cid: BenchmarkClassId, s: number): number => {
    const f = fitOf(cid).nl;
    return Math.max(PREDICTION_FLOOR, Math.exp(f.intercept + f.slope * s));
  };

  const rows: M493ProbeRow[] = [];
  const held = cal.m393.probes.filter((p) => p.split === "HELD_OUT");
  for (const tier of M493_CONTENTION_TIERS) {
    for (const p of held) {
      const u = seededUnit("M493:" + tier.tierId + ":" + p.classId + ":" + p.probeId);
      const ref = Math.max(PREDICTION_FLOOR, p.liveCostRatio * (1 + tier.amplitude * u));
      rows.push(
        Object.freeze({
          probeId: "NOISY:" + tier.tierId + ":" + p.classId + ":" + p.probeId,
          regimeId: "MULTI_TENANT_CONTENTION_JITTER" as const,
          tierOrMix: tier.tierId,
          classOrMix: p.classId,
          referenceCostRatio: round12(ref),
          logTailPredicted: round12(predictLogTailEquivalentLinear(cal, modelOf(p.classId), p.surfaceCoordinate)),
          pureLinearPredicted: round12(lin(p.classId, p.surfaceCoordinate)),
          globalNonlinearPredicted: round12(nl(p.classId, p.surfaceCoordinate)),
        }),
      );
    }
  }

  for (const mix of UNSEEN_MIXES) {
    let base = 0;
    let ltSum = 0;
    let linSum = 0;
    let nlSum = 0;
    const live: Partial<Record<BenchmarkClassId, number>> = {};
    for (const cid of EL_CLASS_IDS) {
      const list = held.filter((p) => p.classId === cid).sort((a, b) => a.surfaceCoordinate - b.surfaceCoordinate);
      const p = list[mix.probeIdx % list.length];
      const w = mix.weights[cid];
      live[cid] = p.liveCostRatio;
      base += w * p.liveCostRatio;
      ltSum += w * predictLogTailEquivalentLinear(cal, modelOf(cid), p.surfaceCoordinate);
      linSum += w * lin(cid, p.surfaceCoordinate);
      nlSum += w * nl(cid, p.surfaceCoordinate);
    }
    const mem = live["memory-hierarchy"] ?? 0;
    const net = live["interconnect-network"] ?? 0;
    const llm = live["llm-inference-runtime"] ?? 0;
    const coupling =
      0.05 * mix.weights["memory-hierarchy"] * mix.weights["interconnect-network"] * mem * net +
      0.03 * mix.weights["llm-inference-runtime"] * mix.weights["memory-hierarchy"] * llm * mem;
    rows.push(
      Object.freeze({
        probeId: "UNSEEN_MIX:" + mix.id,
        regimeId: "UNSEEN_CROSS_CLASS_MIX" as const,
        tierOrMix: mix.id,
        classOrMix: mix.id,
        referenceCostRatio: round12(base + coupling),
        logTailPredicted: round12(ltSum),
        pureLinearPredicted: round12(linSum),
        globalNonlinearPredicted: round12(nlSum),
      }),
    );
  }
  return Object.freeze(rows);
}

export function runM493NoisyCpuStressSuite(): M493NoisyCpuManifest {
  const cal = calibrateEquivalentLinear();
  const m491 = runM491LogTailExtrapolator();
  const rows = buildRows();
  const rowsAgain = buildRows();
  const deterministic = sha256Json(rows) === sha256Json(rowsAgain);

  const jitter = rows.filter((r) => r.regimeId === "MULTI_TENANT_CONTENTION_JITTER");
  const mixes = rows.filter((r) => r.regimeId === "UNSEEN_CROSS_CLASS_MIX");
  const regimes = Object.freeze([
    summarize("REGIME:MULTI_TENANT_CONTENTION_JITTER", "MULTI_TENANT_CONTENTION_JITTER", jitter),
    summarize("REGIME:UNSEEN_CROSS_CLASS_MIX", "UNSEEN_CROSS_CLASS_MIX", mixes),
  ]);
  const tiers = Object.freeze(
    M493_CONTENTION_TIERS.map((t) =>
      summarize("TIER:" + t.tierId, "MULTI_TENANT_CONTENTION_JITTER", jitter.filter((r) => r.tierOrMix === t.tierId)),
    ),
  );
  const scopes = [...regimes, ...tiers];
  const learningEvidence = Object.freeze(
    scopes
      .filter((s) => s.promotion === "NOT_PROMOTED")
      .map((s) =>
        Object.freeze({
          scopeId: s.scopeId,
          status: "NOT_PROMOTED" as const,
          logTailRmse: s.logTailRmse,
          pureLinearRmse: s.pureLinearRmse,
          globalNonlinearRmse: s.globalNonlinearRmse,
          reason: s.promotionReason,
        }),
      ),
  );

  const body = {
    contract: M493_CONTRACT,
    milestone: M493_MILESTONE,
    sequence: M493_SEQUENCE,
    pass: M493_PASS,
    sourceAnchors: Object.freeze({
      calibrationDigestSha256: cal.calibrationDigestSha256,
      m491ManifestSha256: m491.m491LogTailManifestSha256,
    }),
    contentionTiers: M493_CONTENTION_TIERS,
    totalProbeCount: rows.length,
    regimes,
    contentionTierSummaries: tiers,
    deterministicAcrossRuns: deterministic,
    promotedScopes: Object.freeze(scopes.filter((s) => s.promotion === "PROMOTED").map((s) => s.scopeId)),
    notPromotedScopes: Object.freeze(scopes.filter((s) => s.promotion === "NOT_PROMOTED").map((s) => s.scopeId)),
    learningEvidence,
    rows,
    disclosures: Object.freeze([
      "Contention noise is synthetic, SHA-256 seeded and bounded; it is not a measurement of a real multi-tenant customer host.",
      "Unseen cross-class mixes use weights not evaluated in M449, with synthetic cross-class contention coupling.",
      "Every NOT_PROMOTED scope is preserved verbatim in learningEvidence.",
      "All predictions remain SIMULATION_ONLY with evidenceOnly: true and canOverrideCpuGate: false; customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN.",
    ]),
    honesty: Object.freeze({
      liveExecutionSubstrate: "CPU_LIVE" as const,
      modelMode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      customerSavingsStatus: HONESTY_POSTURE.commercialPosture.customerSavingsStatus,
      acquisitionGate: HONESTY_POSTURE.commercialPosture.acquisitionGate,
      physicalBoardStatus: "needs real board" as const,
    }),
    honestyFooter: M493_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  return Object.freeze({ ...body, m493NoisyCpuManifestSha256: sha256Json(body) });
}

export function verifyM493NoisyCpuManifest(candidate: unknown): M493Verification {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m493NoisyCpuManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== sha256Json(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = runM493NoisyCpuStressSuite();
  if (claimed !== live.m493NoisyCpuManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  const h = isRecord(candidate.honesty) ? candidate.honesty : {};
  if (h.canOverrideCpuGate !== false || h.evidenceOnly !== true || h.modelMode !== "SIMULATION_ONLY") {
    codes.push("REJECTED_BOUNDARY_DISHONEST");
  }
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
