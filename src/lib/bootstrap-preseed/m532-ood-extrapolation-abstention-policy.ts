/**
 * M532: Out-of-Range Extrapolation Abstention & Safe CPU_LIVE Fallback Policy.
 *
 * M531-M546 Compute/Silicon First-Vertical Hardening & Bootstrap -> Pre-Seed Launch Readiness,
 * Pass 1, PR 2 of 5.
 *
 * Consolidates the out-of-distribution honesty results of M449 (OOD stress suite), M479
 * (bounded extrapolation guard), M492 (3-way out-of-range benchmark) and M494 (confidence-gated
 * selector) into one explicit production policy:
 *   - EXTRAPOLATED_OUT_OF_RANGE stays honestly NOT_PROMOTED.
 *   - Any out-of-range or low-confidence query abstains and routes to CPU_LIVE direct measurement.
 *   - Zero silent extrapolation: an abstained decision never carries a model estimate, and a
 *     promotion claim on an out-of-range regime is rejected fail-closed.
 *
 * The upstream published statuses are bound by reading the canonical source files and the
 * exported M494 confidence gate parameters and M479 guard parameters; no heavy benchmark replay.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  isRecord,
  sha256Json,
  SHA256_RE,
} from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import { CONFIDENCE_GATE_PARAMS } from "../production-launch/m494-confidence-gated-selector";
import { EXTRAPOLATION_GUARD_PARAMS } from "../aethel-asset/m479-extrapolation-guard";
import { FOUNDRY_HONESTY, VSF_HONESTY_FOOTER } from "../virtual-silicon-foundry/m521-cpu-arch-benchmarks";

export const M532_CONTRACT = "aethel.bootstrap-preseed.m532-ood-extrapolation-abstention-policy/1" as const;
export const M532_MILESTONE = "M532" as const;
export const M532_SEQUENCE =
  "M531-M546 Compute/Silicon First-Vertical Hardening & Bootstrap -> Pre-Seed Launch Readiness" as const;
export const M532_PASS = "PASS_1_FIRST_VERTICAL_HARDENING_AND_FIXES" as const;
export const M532_HONESTY_FOOTER = VSF_HONESTY_FOOTER;

export const M532_UPSTREAM_SOURCES = Object.freeze({
  M449: "src/lib/commercial-launch/m449-ood-generalization.ts",
  M479: "src/lib/aethel-asset/m479-extrapolation-guard.ts",
  M492: "src/lib/production-launch/m492-ood-extrapolation-benchmark.ts",
  M494: "src/lib/production-launch/m494-confidence-gated-selector.ts",
} as const);

export type M532Regime =
  | "INTERIOR_HELD_OUT"
  | "SHIFTED_WORKLOAD_MIX"
  | "BOUNDED_CPU_JITTER"
  | "MODERATE_EXTRAPOLATION"
  | "EXTRAPOLATED_OUT_OF_RANGE"
  | "LOW_CONFIDENCE_ABSTAIN";

export type M532Decision =
  | "SERVE_VERIFIED_INTERIOR_ESTIMATE"
  | "SERVE_MODERATE_EXTRAPOLATION_ESTIMATE_SIMULATION_ONLY"
  | "ABSTAIN_FALLBACK_CPU_LIVE_DIRECT_MEASUREMENT";

export interface M532PolicyRequest {
  readonly regime: M532Regime;
  readonly claimedPromotion: "PROMOTED" | "NOT_PROMOTED";
  readonly normalizedDistanceBeyondEnvelope: number;
  readonly relativeUncertainty: number;
}

export interface M532PolicyDecision {
  readonly regime: M532Regime;
  readonly decision: M532Decision;
  readonly promotionStatus: "PROMOTED" | "NOT_PROMOTED";
  readonly requiresCpuLiveDirectMeasurement: boolean;
  readonly modelEstimateAllowed: boolean;
  readonly silentExtrapolation: false;
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
  readonly fallbackSubstrate: "CPU_LIVE";
  readonly canOverrideCpuGate: false;
}

const REGIMES: readonly M532Regime[] = Object.freeze([
  "INTERIOR_HELD_OUT",
  "SHIFTED_WORKLOAD_MIX",
  "BOUNDED_CPU_JITTER",
  "MODERATE_EXTRAPOLATION",
  "EXTRAPOLATED_OUT_OF_RANGE",
  "LOW_CONFIDENCE_ABSTAIN",
]);

function isRegime(value: unknown): value is M532Regime {
  return typeof value === "string" && (REGIMES as readonly string[]).includes(value);
}

/**
 * Production policy. Fail-closed: malformed input, non-finite distances, or a PROMOTED claim on
 * EXTRAPOLATED_OUT_OF_RANGE is rejected and routed to CPU_LIVE direct measurement.
 */
export function applyM532AbstentionPolicy(request: unknown): M532PolicyDecision {
  const codes: string[] = [];
  if (!isRecord(request) || !isRegime(request.regime)) {
    return Object.freeze({
      regime: "LOW_CONFIDENCE_ABSTAIN" as const,
      decision: "ABSTAIN_FALLBACK_CPU_LIVE_DIRECT_MEASUREMENT" as const,
      promotionStatus: "NOT_PROMOTED" as const,
      requiresCpuLiveDirectMeasurement: true,
      modelEstimateAllowed: false,
      silentExtrapolation: false as const,
      accepted: false,
      rejectionCodes: Object.freeze(["REJECTED_MALFORMED_POLICY_REQUEST"]),
      fallbackSubstrate: "CPU_LIVE" as const,
      canOverrideCpuGate: false as const,
    });
  }
  const regime = request.regime;
  const distance = request.normalizedDistanceBeyondEnvelope;
  const uncertainty = request.relativeUncertainty;
  const claimed = request.claimedPromotion;
  if (claimed !== "PROMOTED" && claimed !== "NOT_PROMOTED") codes.push("REJECTED_MALFORMED_PROMOTION_CLAIM");
  if (typeof distance !== "number" || !Number.isFinite(distance) || distance < 0) {
    codes.push("REJECTED_INVALID_DISTANCE");
  }
  if (typeof uncertainty !== "number" || !Number.isFinite(uncertainty) || uncertainty < 0) {
    codes.push("REJECTED_INVALID_UNCERTAINTY");
  }
  if (regime === "EXTRAPOLATED_OUT_OF_RANGE" && claimed === "PROMOTED") {
    codes.push("REJECTED_SILENT_OOD_PROMOTION");
  }

  const d = typeof distance === "number" && Number.isFinite(distance) ? distance : Number.POSITIVE_INFINITY;
  const u = typeof uncertainty === "number" && Number.isFinite(uncertainty) ? uncertainty : Number.POSITIVE_INFINITY;
  const lowConfidence =
    regime === "LOW_CONFIDENCE_ABSTAIN" ||
    d > CONFIDENCE_GATE_PARAMS.moderateDistanceLimit ||
    u > CONFIDENCE_GATE_PARAMS.failClosedRelativeUncertainty;
  const outOfRange = regime === "EXTRAPOLATED_OUT_OF_RANGE" || d > 0 && regime !== "INTERIOR_HELD_OUT" && lowConfidence;

  let decision: M532Decision;
  if (codes.length > 0 || regime === "EXTRAPOLATED_OUT_OF_RANGE" || lowConfidence || outOfRange) {
    decision = "ABSTAIN_FALLBACK_CPU_LIVE_DIRECT_MEASUREMENT";
  } else if (regime === "MODERATE_EXTRAPOLATION") {
    decision = "SERVE_MODERATE_EXTRAPOLATION_ESTIMATE_SIMULATION_ONLY";
  } else if (regime === "INTERIOR_HELD_OUT" && d === 0) {
    decision = "SERVE_VERIFIED_INTERIOR_ESTIMATE";
  } else if (regime === "SHIFTED_WORKLOAD_MIX" || regime === "BOUNDED_CPU_JITTER") {
    decision = claimed === "PROMOTED" ? "SERVE_VERIFIED_INTERIOR_ESTIMATE" : "ABSTAIN_FALLBACK_CPU_LIVE_DIRECT_MEASUREMENT";
  } else {
    decision = "ABSTAIN_FALLBACK_CPU_LIVE_DIRECT_MEASUREMENT";
  }

  const abstain = decision === "ABSTAIN_FALLBACK_CPU_LIVE_DIRECT_MEASUREMENT";
  const promotionStatus: "PROMOTED" | "NOT_PROMOTED" =
    regime === "EXTRAPOLATED_OUT_OF_RANGE" || abstain || claimed !== "PROMOTED" ? "NOT_PROMOTED" : "PROMOTED";

  return Object.freeze({
    regime,
    decision,
    promotionStatus,
    requiresCpuLiveDirectMeasurement: abstain,
    modelEstimateAllowed: !abstain,
    silentExtrapolation: false as const,
    accepted: codes.length === 0,
    rejectionCodes: Object.freeze(codes),
    fallbackSubstrate: "CPU_LIVE" as const,
    canOverrideCpuGate: false as const,
  });
}

export interface M532UpstreamBinding {
  readonly milestone: keyof typeof M532_UPSTREAM_SOURCES;
  readonly sourceFile: string;
  readonly requiredMarkers: readonly string[];
  readonly missingMarkers: readonly string[];
  readonly bound: boolean;
}

export interface M532PolicyManifest {
  readonly contract: typeof M532_CONTRACT;
  readonly milestone: typeof M532_MILESTONE;
  readonly sequence: typeof M532_SEQUENCE;
  readonly pass: typeof M532_PASS;
  readonly policy: Readonly<{
    outOfRangeStatus: "NOT_PROMOTED";
    outOfRangeRoute: "ABSTAIN_FALLBACK_CPU_LIVE_DIRECT_MEASUREMENT";
    lowConfidenceRoute: "ABSTAIN_FALLBACK_CPU_LIVE_DIRECT_MEASUREMENT";
    silentExtrapolationAllowed: false;
    moderateDistanceLimit: number;
    failClosedRelativeUncertainty: number;
    guardTrainingOnlyCalibration: boolean;
  }>;
  readonly upstreamBindings: readonly M532UpstreamBinding[];
  readonly allUpstreamBound: boolean;
  readonly canonicalDecisions: readonly M532PolicyDecision[];
  readonly outOfRangeDecision: M532PolicyDecision;
  readonly verdict: "OOD_ABSTENTION_POLICY_HELD" | "OOD_ABSTENTION_POLICY_BROKEN_FAIL_CLOSED";
  readonly honesty: typeof FOUNDRY_HONESTY;
  readonly honestyFooter: typeof M532_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m532AbstentionPolicyManifestSha256: string;
}

const REQUIRED_MARKERS: Readonly<Record<keyof typeof M532_UPSTREAM_SOURCES, readonly string[]>> = Object.freeze({
  M449: Object.freeze(["EXTRAPOLATED_OUT_OF_RANGE", "NOT_PROMOTED", "canOverrideCpuGate: false"]),
  M479: Object.freeze(["EXTRAPOLATED_OUT_OF_RANGE NOT_PROMOTED", "NOT_PROMOTED", "canOverrideCpuGate: false"]),
  M492: Object.freeze(["EXTRAPOLATED_OUT_OF_RANGE", "NOT_PROMOTED"]),
  M494: Object.freeze(["ABSTAIN_FALLBACK_CPU_LIVE_DIRECT_MEASUREMENT", "LOW_CONFIDENCE_ABSTAIN", "canOverrideCpuGate: false"]),
});

export const M532_CANONICAL_REQUESTS: readonly M532PolicyRequest[] = Object.freeze([
  Object.freeze({ regime: "INTERIOR_HELD_OUT", claimedPromotion: "PROMOTED", normalizedDistanceBeyondEnvelope: 0, relativeUncertainty: 0.05 }),
  Object.freeze({ regime: "MODERATE_EXTRAPOLATION", claimedPromotion: "NOT_PROMOTED", normalizedDistanceBeyondEnvelope: 0.25, relativeUncertainty: 0.3 }),
  Object.freeze({ regime: "EXTRAPOLATED_OUT_OF_RANGE", claimedPromotion: "NOT_PROMOTED", normalizedDistanceBeyondEnvelope: 1.5, relativeUncertainty: 0.9 }),
  Object.freeze({ regime: "LOW_CONFIDENCE_ABSTAIN", claimedPromotion: "NOT_PROMOTED", normalizedDistanceBeyondEnvelope: 0.8, relativeUncertainty: 0.7 }),
  Object.freeze({ regime: "SHIFTED_WORKLOAD_MIX", claimedPromotion: "PROMOTED", normalizedDistanceBeyondEnvelope: 0, relativeUncertainty: 0.1 }),
  Object.freeze({ regime: "BOUNDED_CPU_JITTER", claimedPromotion: "PROMOTED", normalizedDistanceBeyondEnvelope: 0, relativeUncertainty: 0.1 }),
] as const);

const cached: M532PolicyManifest | null = null;

export function buildM532AbstentionPolicyManifest(repoRoot: string = process.cwd()): M532PolicyManifest {
  if (cached !== null && repoRoot === process.cwd()) return cached;
  const bindings = (Object.keys(M532_UPSTREAM_SOURCES) as (keyof typeof M532_UPSTREAM_SOURCES)[]).map((milestone) => {
    const sourceFile = M532_UPSTREAM_SOURCES[milestone];
    let text = "";
    try {
      text = readFileSync(path.join(repoRoot, sourceFile), "utf8");
    } catch {
      text = "";
    }
    const missing = REQUIRED_MARKERS[milestone].filter((marker) => !text.includes(marker));
    return Object.freeze({
      milestone,
      sourceFile,
      requiredMarkers: REQUIRED_MARKERS[milestone],
      missingMarkers: Object.freeze(missing),
      bound: text.length > 0 && missing.length === 0,
    });
  });
  const allUpstreamBound = bindings.every((b) => b.bound);
  const canonicalDecisions = Object.freeze(M532_CANONICAL_REQUESTS.map((r) => applyM532AbstentionPolicy(r)));
  const outOfRangeDecision = canonicalDecisions[2];
  const interior = canonicalDecisions[0];
  const held =
    allUpstreamBound &&
    outOfRangeDecision.decision === "ABSTAIN_FALLBACK_CPU_LIVE_DIRECT_MEASUREMENT" &&
    outOfRangeDecision.promotionStatus === "NOT_PROMOTED" &&
    outOfRangeDecision.requiresCpuLiveDirectMeasurement &&
    !outOfRangeDecision.modelEstimateAllowed &&
    interior.decision === "SERVE_VERIFIED_INTERIOR_ESTIMATE" &&
    canonicalDecisions.every((d) => d.accepted && d.silentExtrapolation === false && d.canOverrideCpuGate === false) &&
    canonicalDecisions[3].decision === "ABSTAIN_FALLBACK_CPU_LIVE_DIRECT_MEASUREMENT";

  const body = {
    contract: M532_CONTRACT,
    milestone: M532_MILESTONE,
    sequence: M532_SEQUENCE,
    pass: M532_PASS,
    policy: Object.freeze({
      outOfRangeStatus: "NOT_PROMOTED" as const,
      outOfRangeRoute: "ABSTAIN_FALLBACK_CPU_LIVE_DIRECT_MEASUREMENT" as const,
      lowConfidenceRoute: "ABSTAIN_FALLBACK_CPU_LIVE_DIRECT_MEASUREMENT" as const,
      silentExtrapolationAllowed: false as const,
      moderateDistanceLimit: CONFIDENCE_GATE_PARAMS.moderateDistanceLimit,
      failClosedRelativeUncertainty: CONFIDENCE_GATE_PARAMS.failClosedRelativeUncertainty,
      guardTrainingOnlyCalibration: EXTRAPOLATION_GUARD_PARAMS.trainingOnlyCalibration,
    }),
    upstreamBindings: Object.freeze(bindings),
    allUpstreamBound,
    canonicalDecisions,
    outOfRangeDecision,
    verdict: held
      ? ("OOD_ABSTENTION_POLICY_HELD" as const)
      : ("OOD_ABSTENTION_POLICY_BROKEN_FAIL_CLOSED" as const),
    honesty: FOUNDRY_HONESTY,
    honestyFooter: M532_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  return Object.freeze({ ...body, m532AbstentionPolicyManifestSha256: sha256Json(body) });
}

export function verifyM532AbstentionPolicyManifest(candidate: unknown): {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
} {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m532AbstentionPolicyManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_RE.test(claimed) || claimed !== sha256Json(rest)) {
    codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  }
  const live = buildM532AbstentionPolicyManifest();
  if (claimed !== live.m532AbstentionPolicyManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  if (candidate.contract !== M532_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  const policy = candidate.policy;
  if (!isRecord(policy) || policy.outOfRangeStatus !== "NOT_PROMOTED") codes.push("REJECTED_SILENT_OOD_PROMOTION");
  if (!isRecord(policy) || policy.silentExtrapolationAllowed !== false) codes.push("REJECTED_SILENT_EXTRAPOLATION");
  if (!isRecord(policy) || policy.outOfRangeRoute !== "ABSTAIN_FALLBACK_CPU_LIVE_DIRECT_MEASUREMENT") {
    codes.push("REJECTED_FALLBACK_ROUTE_BYPASS");
  }
  const oor = candidate.outOfRangeDecision;
  if (!isRecord(oor) || oor.promotionStatus !== "NOT_PROMOTED" || oor.requiresCpuLiveDirectMeasurement !== true) {
    codes.push("REJECTED_OUT_OF_RANGE_DECISION_DRIFT");
  }
  if (candidate.allUpstreamBound !== true) codes.push("REJECTED_UPSTREAM_BINDING_MISSING");
  const h = candidate.honesty;
  if (!isRecord(h) || h.canOverrideCpuGate !== false || h.liveHardwareMeasured !== false) {
    codes.push("REJECTED_HONESTY_OVERCLAIM");
  }
  if (candidate.verdict !== "OOD_ABSTENTION_POLICY_HELD") codes.push("REJECTED_VERDICT_NOT_HELD");
  return { accepted: codes.length === 0, rejectionCodes: Array.from(new Set(codes)) };
}
