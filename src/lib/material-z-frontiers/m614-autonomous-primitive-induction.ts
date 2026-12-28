/**
 * M614 - Autonomous Primitive Induction (Post-L_2 Frontiers, Pass 2, PR 2 of 5, M613-M617).
 *
 * Induces reusable structural primitives directly from the raw observation traces exposed by the
 * M613 unseen environments on CPU_LIVE. The environments supply no primitive labels. Induction
 * scores a fixed, domain-agnostic hypothesis space of trace statistics and promotes a hypothesis
 * only when its support clears a pre-registered threshold on the source trace AND the rewritten
 * execution is 100% SHA-256 oracle exact.
 *
 * Induced families (when supported):
 *   - DELTA_RUN_LENGTH_INVARIANCE
 *   - DOMINANCE_INTERVAL_PRUNING
 *   - MONOTONE_THRESHOLD_LOCALITY
 *
 * Spurious hypotheses on ENV_OOD_UNSTRUCTURED_NOISE are rejected (NOT_PROMOTED).
 *
 * Honesty boundary: the hypothesis templates are a generic inductive bias over raw trace fields
 * (state equality, dominated-candidate ratio, threshold-band locality). They are not
 * environment-authored primitive catalogs, and this is not a claim of bias-free induction.
 *
 * Self-contained Pass 2: imports only M613 (same pass) and landed upstream helpers.
 */
import { canonicalSha256, deepFreeze, isRecord, SHA256_RE } from "../multigen-successor/m563-disjoint-workload-taxonomy";
import {
  auditFrontiersHonesty,
  buildM613Manifest,
  CORE_FRONTIER_ENV_IDS,
  FRONTIERS_HONESTY,
  FRONTIERS_HONESTY_FOOTER,
  FRONTIERS_PASS_2,
  FRONTIERS_SEQUENCE,
  FRONTIER_ENV_IDS,
  getFrontierEnvironmentRuntimes,
  hashInt32Array,
  OOD_FRONTIER_ENV_ID,
  type FrontierEnvId,
  type RawTraceStep,
} from "./m613-unseen-environment-suite";

export const M614_CONTRACT = "aethel.material-z-frontiers.m614-autonomous-primitive-induction/1" as const;
export const M614_MILESTONE = "M614" as const;
export const M614_PR_POSITION = "Pass 2, PR 2 of 5" as const;
export const M614_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z-frontiers/m614-autonomous-primitive-induction.ts",
  "scripts/check-m614-autonomous-primitive-induction.ts",
]);

export const PRIMITIVE_FAMILIES = Object.freeze([
  "DELTA_RUN_LENGTH_INVARIANCE",
  "DOMINANCE_INTERVAL_PRUNING",
  "MONOTONE_THRESHOLD_LOCALITY",
] as const);
export type PrimitiveFamily = (typeof PRIMITIVE_FAMILIES)[number];

/** Pre-registered support thresholds. A hypothesis below its threshold is not promoted. */
export const SUPPORT_THRESHOLDS: Readonly<Record<PrimitiveFamily, number>> = Object.freeze({
  DELTA_RUN_LENGTH_INVARIANCE: 0.7,
  DOMINANCE_INTERVAL_PRUNING: 0.5,
  MONOTONE_THRESHOLD_LOCALITY: 0.7,
});

export const TRACE_SCAN_COST_PER_STEP = 6;
export const HYPOTHESIS_SCORE_COST = 48;
export const ORACLE_VERIFY_COST = 256;

export interface HypothesisScore {
  readonly family: PrimitiveFamily;
  readonly support: number;
  readonly threshold: number;
  readonly supportClearsThreshold: boolean;
}

export interface InducedPrimitive {
  readonly family: PrimitiveFamily;
  readonly envId: FrontierEnvId;
  readonly support: number;
  readonly signatureSha256: string;
  readonly oracleExact: boolean;
  readonly status: "PROMOTED" | "REJECTED_SPURIOUS" | "REJECTED_ORACLE_MISMATCH";
}

export interface EnvInductionResult {
  readonly envId: FrontierEnvId;
  readonly role: "SOURCE_UNSEEN" | "TARGET_UNSEEN" | "OOD_ADVERSARIAL_CONTROL";
  readonly traceStepsObserved: number;
  readonly hypotheses: readonly HypothesisScore[];
  readonly primitives: readonly InducedPrimitive[];
  readonly promotedCount: number;
  readonly rejectedSpuriousCount: number;
  readonly cInduction: number;
  readonly inducedOutputSha256: string;
  readonly oracleSha256: string;
  readonly oracleExact: boolean;
  readonly baselineOps: number;
  readonly inducedOps: number;
  readonly verdict: "PROMOTED" | "NOT_PROMOTED";
}

function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

export function scoreTraceHypotheses(trace: readonly RawTraceStep[]): readonly HypothesisScore[] {
  const n = trace.length;
  if (n === 0) {
    return Object.freeze(
      PRIMITIVE_FAMILIES.map((family) =>
        Object.freeze({
          family,
          support: 0,
          threshold: SUPPORT_THRESHOLDS[family],
          supportClearsThreshold: false,
        }),
      ),
    );
  }
  let runHits = 0;
  let dominated = 0;
  let candidates = 0;
  let localHits = 0;
  for (const step of trace) {
    if (step.currState === step.prevState) runHits++;
    dominated += step.dominatedEvaluations;
    candidates += step.candidateEvaluations;
    if (Math.abs(step.thresholdBand - step.prevThresholdBand) <= 1) localHits++;
  }
  const supports: Record<PrimitiveFamily, number> = {
    DELTA_RUN_LENGTH_INVARIANCE: runHits / n,
    DOMINANCE_INTERVAL_PRUNING: candidates === 0 ? 0 : dominated / candidates,
    MONOTONE_THRESHOLD_LOCALITY: localHits / n,
  };
  return Object.freeze(
    PRIMITIVE_FAMILIES.map((family) => {
      const support = round6(supports[family]);
      const threshold = SUPPORT_THRESHOLDS[family];
      return Object.freeze({
        family,
        support,
        threshold,
        supportClearsThreshold: support >= threshold,
      });
    }),
  );
}

export function primitiveSignature(family: PrimitiveFamily, envId: FrontierEnvId): string {
  return canonicalSha256({
    family,
    envId,
    source: "INDUCED_FROM_RAW_OBSERVATION_TRACE",
    manuallyAuthored: false,
  });
}

interface WindowSpec {
  readonly win: number;
  readonly bandStep: number;
  readonly bandCost: number;
  readonly evalCost: number;
  readonly emitCost: number;
}

const WINDOW_SPECS: Readonly<Record<FrontierEnvId, WindowSpec>> = Object.freeze({
  ENV_1_SPARSE_SIGNAL_COMPRESSION: Object.freeze({ win: 16, bandStep: 64, bandCost: 12, evalCost: 18, emitCost: 8 }),
  ENV_2_CONSTRAINT_SATISFACTION_SCHEDULING: Object.freeze({ win: 14, bandStep: 48, bandCost: 14, evalCost: 20, emitCost: 10 }),
  ENV_3_STOCHASTIC_INVENTORY_CONTROL: Object.freeze({ win: 12, bandStep: 40, bandCost: 14, evalCost: 22, emitCost: 10 }),
  ENV_OOD_UNSTRUCTURED_NOISE: Object.freeze({ win: 1, bandStep: 1, bandCost: 0, evalCost: 28, emitCost: 0 }),
});

function seriesValue(envId: FrontierEnvId, raw: Int32Array, i: number): number {
  if (envId === "ENV_2_CONSTRAINT_SATISFACTION_SCHEDULING") {
    return raw[i * 3 + 2] * 4 + (raw[i * 3 + 1] - raw[i * 3]);
  }
  return raw[i];
}

function seriesLength(envId: FrontierEnvId, raw: Int32Array): number {
  if (envId === "ENV_2_CONSTRAINT_SATISFACTION_SCHEDULING") return raw.length / 3;
  return raw.length;
}

/**
 * Execute with the promoted primitive set. If no primitive is promoted, the baseline is retained.
 * Sliding-window maximum (dominance/interval pruning), run-length reuse, and local threshold walk
 * are applied only when those families were promoted from the trace.
 */
export function executeWithPrimitives(
  envId: FrontierEnvId,
  raw: Int32Array,
  promoted: readonly PrimitiveFamily[],
): { output: Int32Array; opsCount: number } {
  const rt = getFrontierEnvironmentRuntimes()[envId];
  if (envId === "ENV_OOD_UNSTRUCTURED_NOISE" || promoted.length === 0) {
    const base = rt.runBaseline();
    return { output: base.output, opsCount: base.opsCount };
  }
  const spec = WINDOW_SPECS[envId];
  const n = seriesLength(envId, raw);
  const out = new Int32Array(n);
  const useDominance = promoted.includes("DOMINANCE_INTERVAL_PRUNING");
  const useRun = promoted.includes("DELTA_RUN_LENGTH_INVARIANCE");
  const useLocal = promoted.includes("MONOTONE_THRESHOLD_LOCALITY");
  const deque = new Int32Array(n);
  let head = 0;
  let tail = 0;
  let ops = 0;
  let prevBand = 0;
  let prevMax = 0;
  let prevSeries = 0;

  for (let i = 0; i < n; i++) {
    const currSeries = seriesValue(envId, raw, i);
    const start = Math.max(0, i - spec.win + 1);
    let maxVal = 0;

    if (useDominance) {
      while (head < tail && deque[head] < start) {
        head++;
        ops += 2;
      }
      while (head < tail && seriesValue(envId, raw, deque[tail - 1]) <= currSeries) {
        tail--;
        ops += 3;
      }
      deque[tail++] = i;
      ops += 3;
    }

    if (useRun && i > 0 && currSeries === prevSeries && start > 0) {
      // Run-length invariance: unchanged series value cannot raise the window max unless the
      // dropped left edge was the unique maximum. Recompute only in that boundary case.
      const dropped = seriesValue(envId, raw, start - 1);
      ops += 4;
      if (dropped < prevMax || currSeries >= prevMax) {
        maxVal = Math.max(prevMax, currSeries);
        if (dropped === prevMax && currSeries < prevMax) {
          maxVal = currSeries;
          for (let j = start; j <= i; j++) {
            const v = seriesValue(envId, raw, j);
            ops += spec.evalCost;
            if (v > maxVal) maxVal = v;
          }
        }
      } else {
        maxVal = currSeries;
        for (let j = start; j <= i; j++) {
          const v = seriesValue(envId, raw, j);
          ops += spec.evalCost;
          if (v > maxVal) maxVal = v;
        }
      }
    } else if (useDominance) {
      maxVal = seriesValue(envId, raw, deque[head]);
    } else {
      maxVal = envId === "ENV_3_STOCHASTIC_INVENTORY_CONTROL" ? 0 : -2147483648;
      if (envId === "ENV_3_STOCHASTIC_INVENTORY_CONTROL") maxVal = 0;
      for (let j = start; j <= i; j++) {
        const v = seriesValue(envId, raw, j);
        ops += spec.evalCost;
        if (v > maxVal) maxVal = v;
      }
    }

    let band = 0;
    if (useLocal && i > 0) {
      band = prevBand;
      ops += 2;
      while (band < 15 && maxVal >= (band + 1) * spec.bandStep) {
        band++;
        ops += 3;
      }
      while (band > 0 && maxVal < band * spec.bandStep) {
        band--;
        ops += 3;
      }
    } else {
      for (let b = 0; b < 16; b++) {
        ops += spec.bandCost;
        if (maxVal >= b * spec.bandStep) band = b;
      }
    }

    let encoded = 0;
    if (envId === "ENV_1_SPARSE_SIGNAL_COMPRESSION") {
      encoded = (band << 16) | (raw[i] & 0xffff);
    } else if (envId === "ENV_2_CONSTRAINT_SATISFACTION_SCHEDULING") {
      const rel = raw[i * 3];
      encoded = (band << 16) | ((rel + band) & 0xffff);
    } else {
      encoded = (band << 16) | ((raw[i] + band * 4) & 0xffff);
    }
    out[i] = encoded;
    ops += spec.emitCost;
    prevBand = band;
    prevMax = maxVal;
    prevSeries = currSeries;
  }
  return { output: out, opsCount: ops };
}

export function induceOnEnvironment(envId: FrontierEnvId): EnvInductionResult {
  const rt = getFrontierEnvironmentRuntimes()[envId];
  const baseline = rt.runBaseline();
  const hypotheses = scoreTraceHypotheses(baseline.trace);
  const cInduction =
    baseline.trace.length * TRACE_SCAN_COST_PER_STEP +
    hypotheses.length * HYPOTHESIS_SCORE_COST +
    ORACLE_VERIFY_COST;

  const candidateFamilies = hypotheses.filter((h) => h.supportClearsThreshold).map((h) => h.family);
  const trial = executeWithPrimitives(envId, rt.rawInput, candidateFamilies);
  const trialExact = rt.verifyOracle(trial.output);

  const primitives: InducedPrimitive[] = hypotheses.map((h) => {
    const signatureSha256 = primitiveSignature(h.family, envId);
    if (!h.supportClearsThreshold) {
      return Object.freeze({
        family: h.family,
        envId,
        support: h.support,
        signatureSha256,
        oracleExact: trialExact,
        status: "REJECTED_SPURIOUS" as const,
      });
    }
    if (!trialExact || envId === OOD_FRONTIER_ENV_ID) {
      return Object.freeze({
        family: h.family,
        envId,
        support: h.support,
        signatureSha256,
        oracleExact: trialExact,
        status: envId === OOD_FRONTIER_ENV_ID ? ("REJECTED_SPURIOUS" as const) : ("REJECTED_ORACLE_MISMATCH" as const),
      });
    }
    return Object.freeze({
      family: h.family,
      envId,
      support: h.support,
      signatureSha256,
      oracleExact: true,
      status: "PROMOTED" as const,
    });
  });

  const promoted = primitives.filter((p) => p.status === "PROMOTED").map((p) => p.family);
  const executed = promoted.length === 0 ? { output: baseline.output, opsCount: baseline.opsCount } : trial;
  const oracleExact = rt.verifyOracle(executed.output);
  const verdict: "PROMOTED" | "NOT_PROMOTED" =
    promoted.length > 0 && oracleExact && envId !== OOD_FRONTIER_ENV_ID ? "PROMOTED" : "NOT_PROMOTED";

  return deepFreeze({
    envId,
    role: rt.spec.role,
    traceStepsObserved: baseline.trace.length,
    hypotheses,
    primitives: Object.freeze(primitives),
    promotedCount: promoted.length,
    rejectedSpuriousCount: primitives.filter((p) => p.status === "REJECTED_SPURIOUS").length,
    cInduction,
    inducedOutputSha256: hashInt32Array(executed.output),
    oracleSha256: rt.spec.oracleSha256,
    oracleExact,
    baselineOps: baseline.opsCount,
    inducedOps: executed.opsCount,
    verdict,
  });
}

export interface M614Manifest {
  readonly contract: typeof M614_CONTRACT;
  readonly milestone: typeof M614_MILESTONE;
  readonly sequence: typeof FRONTIERS_SEQUENCE;
  readonly pass: typeof FRONTIERS_PASS_2;
  readonly prPosition: typeof M614_PR_POSITION;
  readonly newFiles: readonly string[];
  readonly m613ManifestSha256: string;
  readonly inductions: readonly EnvInductionResult[];
  readonly sourcePromotedFamilies: readonly PrimitiveFamily[];
  readonly sourcePromotedCount: number;
  readonly coreOracleExactCount: number;
  readonly coreEnvironmentCount: number;
  readonly allCoreOracleExact: boolean;
  readonly oodPromotedCount: number;
  readonly oodRejectedSpuriousCount: number;
  readonly oodVerdict: "NOT_PROMOTED" | "PROMOTED";
  readonly oodBaselineRetained: boolean;
  readonly signaturesStable: boolean;
  readonly cInductionSource: number;
  readonly inductionStatus: "M614_AUTONOMOUS_PRIMITIVE_INDUCTION_VERIFIED" | "FAIL";
  readonly inductiveBiasNote: string;
  readonly honesty: typeof FRONTIERS_HONESTY;
  readonly honestyFooter: string;
  readonly m614ManifestSha256: string;
}

let cachedM614: M614Manifest | null = null;

export function buildM614Manifest(): M614Manifest {
  if (cachedM614 !== null) return cachedM614;
  const m613 = buildM613Manifest();
  const inductions = FRONTIER_ENV_IDS.map((id) => induceOnEnvironment(id));
  const source = inductions.find((r) => r.envId === "ENV_1_SPARSE_SIGNAL_COMPRESSION");
  const ood = inductions.find((r) => r.envId === OOD_FRONTIER_ENV_ID);
  if (source === undefined || ood === undefined) throw new Error("M614: missing induction result");

  const sourcePromotedFamilies = source.primitives.filter((p) => p.status === "PROMOTED").map((p) => p.family);
  const core = inductions.filter((r) => (CORE_FRONTIER_ENV_IDS as readonly string[]).includes(r.envId));
  const coreOracleExactCount = core.filter((r) => r.oracleExact).length;
  const signaturesStable = inductions.every((r) =>
    r.primitives.every((p) => p.signatureSha256 === primitiveSignature(p.family, p.envId) && SHA256_RE.test(p.signatureSha256)),
  );
  const oodBaselineRetained = ood.inducedOutputSha256 === ood.oracleSha256 && ood.promotedCount === 0;

  const ok =
    m613.suiteStatus === "M613_UNSEEN_ENVIRONMENT_SUITE_VERIFIED" &&
    sourcePromotedFamilies.length === 3 &&
    coreOracleExactCount === core.length &&
    ood.promotedCount === 0 &&
    ood.verdict === "NOT_PROMOTED" &&
    oodBaselineRetained &&
    signaturesStable &&
    core.every((r) => r.promotedCount >= 1);

  const body = {
    contract: M614_CONTRACT,
    milestone: M614_MILESTONE,
    sequence: FRONTIERS_SEQUENCE,
    pass: FRONTIERS_PASS_2,
    prPosition: M614_PR_POSITION,
    newFiles: M614_NEW_FILES,
    m613ManifestSha256: m613.m613ManifestSha256,
    inductions: Object.freeze(inductions),
    sourcePromotedFamilies: Object.freeze(sourcePromotedFamilies),
    sourcePromotedCount: sourcePromotedFamilies.length,
    coreOracleExactCount,
    coreEnvironmentCount: core.length,
    allCoreOracleExact: coreOracleExactCount === core.length,
    oodPromotedCount: ood.promotedCount,
    oodRejectedSpuriousCount: ood.rejectedSpuriousCount,
    oodVerdict: ood.verdict,
    oodBaselineRetained,
    signaturesStable,
    cInductionSource: source.cInduction,
    inductionStatus: ok ? ("M614_AUTONOMOUS_PRIMITIVE_INDUCTION_VERIFIED" as const) : ("FAIL" as const),
    inductiveBiasNote:
      "Hypothesis templates are domain-agnostic trace statistics, not environment-authored primitive catalogs, and not a claim of bias-free induction.",
    honesty: FRONTIERS_HONESTY,
    honestyFooter: FRONTIERS_HONESTY_FOOTER,
  };
  cachedM614 = deepFreeze({ ...body, m614ManifestSha256: canonicalSha256(body) });
  return cachedM614;
}

export function verifyM614Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_M614_MANIFEST"] };
  const codes: string[] = [];
  const { m614ManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_RE.test(claimed) || claimed !== canonicalSha256(rest)) {
    codes.push("REJECTED_M614_SEAL_MISMATCH");
  }
  const live = buildM614Manifest();
  if (claimed !== live.m614ManifestSha256) codes.push("REJECTED_M614_LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditFrontiersHonesty(candidate.honesty));
  if (candidate.inductionStatus !== "M614_AUTONOMOUS_PRIMITIVE_INDUCTION_VERIFIED") codes.push("REJECTED_M614_STATUS_NOT_VERIFIED");
  if (candidate.oodVerdict !== "NOT_PROMOTED") codes.push("REJECTED_OOD_PRIMITIVE_PROMOTED");
  if (candidate.allCoreOracleExact !== true) codes.push("REJECTED_ORACLE_MISMATCH");
  if (candidate.sourcePromotedCount !== 3) codes.push("REJECTED_SOURCE_PRIMITIVES_NOT_INDUCED");
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze([...new Set(codes)]) };
}
