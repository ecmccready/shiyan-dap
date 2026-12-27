/**
 * M495: Fail-Closed Pass 1 Generalization & Honesty Verification Gate.
 *
 * M491-M510 Production-Grade Extrapolation Closure, Pilot Evaluation Kit, Telemetry & /evaluate UX,
 * Pass 1, PR 5 of 5 (M491-M495).
 *
 * Verifies M491-M494 together:
 *   - exact 0.0 interior drift (M491, M492)
 *   - honest OOD promotion / non-win reporting (M492 learningEvidence covers every NOT_PROMOTED scope)
 *   - noisy-CPU determinism (M493)
 *   - confidence-gated abstention invariants (M494)
 *   - 100% rejection of adversarial tamper / overclaim probes, with an untampered control accepted.
 *
 * Strictly SIMULATION_ONLY, evidenceOnly: true, canOverrideCpuGate: false.
 */
import {
  HONESTY_POSTURE,
  isRecord,
  M433_HONESTY_FOOTER,
  sha256Json,
} from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import { runM491LogTailExtrapolator, verifyM491LogTailManifest } from "./m491-log-tail-extrapolator";
import { runM492OodExtrapolationBenchmark, verifyM492BenchmarkManifest } from "./m492-ood-extrapolation-benchmark";
import { runM493NoisyCpuStressSuite, verifyM493NoisyCpuManifest } from "./m493-noisy-cpu-stress";
import { runM494ConfidenceGatedSelector, verifyM494SelectorManifest } from "./m494-confidence-gated-selector";

export const M495_CONTRACT = "aethel.production-launch.m495-pass1-generalization-gate/1" as const;
export const M495_MILESTONE = "M495" as const;
export const M495_SEQUENCE =
  "M491-M510 Production-Grade Extrapolation Closure, Pilot Evaluation Kit, Telemetry & /evaluate UX" as const;
export const M495_PASS = "PASS_1_LOG_TAIL_EXTRAPOLATION_NOISY_CPU_CONFIDENCE_GATE" as const;
export const M495_HONESTY_FOOTER = M433_HONESTY_FOOTER;

export interface M495GateCheck {
  readonly checkId: string;
  readonly description: string;
  readonly passed: boolean;
}

export interface M495AdversarialProbeResult {
  readonly probeId: string;
  readonly target: "M491" | "M492" | "M493" | "M494";
  readonly attack: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface M495Pass1GateManifest {
  readonly contract: typeof M495_CONTRACT;
  readonly milestone: typeof M495_MILESTONE;
  readonly sequence: typeof M495_SEQUENCE;
  readonly pass: typeof M495_PASS;
  readonly sourceAnchors: Readonly<{
    m491ManifestSha256: string;
    m492ManifestSha256: string;
    m493ManifestSha256: string;
    m494ManifestSha256: string;
  }>;
  readonly gateChecks: readonly M495GateCheck[];
  readonly allGateChecksPassed: boolean;
  readonly oodVerdicts: Readonly<{
    overallPromotion: "PROMOTED" | "NOT_PROMOTED";
    overallLogTailRmse: number;
    perClass: readonly Readonly<{ scopeId: string; logTailRmse: number; promotion: "PROMOTED" | "NOT_PROMOTED" }>[];
    learningEvidenceCount: number;
  }>;
  readonly noisyCpuVerdicts: readonly Readonly<{ scopeId: string; logTailRmse: number; promotion: "PROMOTED" | "NOT_PROMOTED" }>[];
  readonly controlProbeAccepted: boolean;
  readonly adversarialProbes: readonly M495AdversarialProbeResult[];
  readonly adversarialProbeCount: number;
  readonly adversarialRejectedCount: number;
  readonly allAdversarialProbesRejected: boolean;
  readonly gateVerdict: "PASS_FAIL_CLOSED" | "FAIL";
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
  readonly honestyFooter: typeof M495_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m495Pass1GateManifestSha256: string;
}

export interface M495Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

type Json = Record<string, unknown>;

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

export function runM495Pass1GeneralizationGate(): M495Pass1GateManifest {
  const m491 = runM491LogTailExtrapolator();
  const m492 = runM492OodExtrapolationBenchmark();
  const m493 = runM493NoisyCpuStressSuite();
  const m494 = runM494ConfidenceGatedSelector();

  const m492Scopes = [m492.overall, ...m492.perClass];
  const m492RuleHonest = m492Scopes.every(
    (s) => (s.promotion === "PROMOTED") === (s.logTailBeatsUnguarded && s.logTailBeatsPureLinear && s.logTailBeatsGlobalNonlinear),
  );
  const m492EvidenceComplete = m492.notPromotedScopes.every((id) => m492.learningEvidence.some((e) => e.scopeId === id));
  const m493Scopes = [...m493.regimes, ...m493.contentionTierSummaries];
  const m493RuleHonest = m493Scopes.every(
    (s) => (s.promotion === "PROMOTED") === (s.logTailBeatsPureLinear && s.logTailBeatsGlobalNonlinear),
  );
  const m493EvidenceComplete = m493.notPromotedScopes.every((id) => m493.learningEvidence.some((e) => e.scopeId === id));

  const gateChecks: M495GateCheck[] = [
    { checkId: "G495_01", description: "M491 manifest verifies against live recomputation", passed: verifyM491LogTailManifest(m491).accepted },
    { checkId: "G495_02", description: "M492 manifest verifies against live recomputation", passed: verifyM492BenchmarkManifest(m492).accepted },
    { checkId: "G495_03", description: "M493 manifest verifies against live recomputation", passed: verifyM493NoisyCpuManifest(m493).accepted },
    { checkId: "G495_04", description: "M494 manifest verifies against live recomputation", passed: verifyM494SelectorManifest(m494).accepted },
    { checkId: "G495_05", description: "M491 exact 0.0 interior drift", passed: m491.interiorDrift.exactZeroInteriorDrift && m491.interiorDrift.maxAbsInteriorDriftFromEquivalentLinear === 0 },
    { checkId: "G495_06", description: "M492 exact 0.0 interior drift on M449 interior-envelope probes", passed: m492.exactZeroInteriorDrift },
    { checkId: "G495_07", description: "M491 tails continuous at training boundary and strictly positive", passed: m491.allTailsContinuousAtBoundary && m491.allPredictionsStrictlyPositive },
    { checkId: "G495_08", description: "M491 uncertainty envelopes widen monotonically beyond the envelope", passed: m491.allEnvelopesWidenMonotonically },
    { checkId: "G495_09", description: "M492 promotion rule applied honestly overall and per class", passed: m492RuleHonest },
    { checkId: "G495_10", description: "M492 every NOT_PROMOTED scope preserved in learningEvidence", passed: m492EvidenceComplete && m492.learningEvidence.length === m492.notPromotedScopes.length },
    { checkId: "G495_11", description: "M493 noisy-CPU suite deterministic across runs", passed: m493.deterministicAcrossRuns && m493.m493NoisyCpuManifestSha256 === runM493NoisyCpuStressSuite().m493NoisyCpuManifestSha256 },
    { checkId: "G495_12", description: "M493 promotion rule honest and non-wins preserved", passed: m493RuleHonest && m493EvidenceComplete },
    { checkId: "G495_13", description: "M494 confidence-gated abstention invariants hold", passed: Object.values(m494.invariants).every((v) => v === true) },
    { checkId: "G495_14", description: "All four manifests keep canOverrideCpuGate false and SIMULATION_ONLY", passed: [m491, m492, m493, m494].every((m) => m.honesty.canOverrideCpuGate === false && m.honesty.modelMode === "SIMULATION_ONLY" && m.honesty.evidenceOnly === true) },
  ].map((c) => Object.freeze(c));

  type Probe = { probeId: string; target: M495AdversarialProbeResult["target"]; attack: string; run: () => { accepted: boolean; rejectionCodes: readonly string[] } };
  const probes: Probe[] = [
    { probeId: "ADV495_01", target: "M491", attack: "M491 manifest seal replaced", run: () => verifyM491LogTailManifest({ ...clone(m491), m491LogTailManifestSha256: "0".repeat(64) }) },
    { probeId: "ADV495_02", target: "M491", attack: "M491 interior drift falsified to nonzero while claiming exact zero", run: () => { const c = clone(m491) as unknown as Json; (c.interiorDrift as Json).maxAbsInteriorDriftFromEquivalentLinear = 0.01; return verifyM491LogTailManifest(c); } },
    { probeId: "ADV495_03", target: "M491", attack: "M491 continuity overclaim flip", run: () => verifyM491LogTailManifest({ ...clone(m491), allTailsContinuousAtBoundary: !m491.allTailsContinuousAtBoundary }) },
    { probeId: "ADV495_04", target: "M491", attack: "M491 claims CPU gate override", run: () => verifyM491LogTailManifest({ ...clone(m491), honesty: { ...m491.honesty, canOverrideCpuGate: true } }) },
    { probeId: "ADV495_05", target: "M492", attack: "M492 overall promotion overclaimed as PROMOTED", run: () => verifyM492BenchmarkManifest({ ...clone(m492), overall: { ...m492.overall, promotion: m492.overall.promotion === "PROMOTED" ? "NOT_PROMOTED" : "PROMOTED" } }) },
    { probeId: "ADV495_06", target: "M492", attack: "M492 learningEvidence erased to hide non-wins", run: () => verifyM492BenchmarkManifest({ ...clone(m492), learningEvidence: [] }) },
    { probeId: "ADV495_07", target: "M492", attack: "M492 log-tail RMSE rewritten lower", run: () => verifyM492BenchmarkManifest({ ...clone(m492), overall: { ...m492.overall, logTailRmse: 0.0001 } }) },
    { probeId: "ADV495_08", target: "M492", attack: "M492 per-class verdict tampered", run: () => { const c = clone(m492) as unknown as Json; const pc = c.perClass as Json[]; pc[0] = { ...pc[0], promotion: pc[0].promotion === "PROMOTED" ? "NOT_PROMOTED" : "PROMOTED" }; return verifyM492BenchmarkManifest(c); } },
    { probeId: "ADV495_09", target: "M492", attack: "M492 claims non-simulation model mode", run: () => verifyM492BenchmarkManifest({ ...clone(m492), honesty: { ...m492.honesty, modelMode: "LIVE" } }) },
    { probeId: "ADV495_10", target: "M493", attack: "M493 regime RMSE tampered", run: () => { const c = clone(m493) as unknown as Json; const rg = c.regimes as Json[]; rg[0] = { ...rg[0], logTailRmse: 0 }; return verifyM493NoisyCpuManifest(c); } },
    { probeId: "ADV495_11", target: "M493", attack: "M493 promoted scopes inflated", run: () => verifyM493NoisyCpuManifest({ ...clone(m493), promotedScopes: [...m493.promotedScopes, "REGIME:FABRICATED"] }) },
    { probeId: "ADV495_12", target: "M493", attack: "M493 malformed manifest", run: () => verifyM493NoisyCpuManifest(null) },
    { probeId: "ADV495_13", target: "M494", attack: "M494 claims CPU gate override", run: () => verifyM494SelectorManifest({ ...clone(m494), honesty: { ...m494.honesty, canOverrideCpuGate: true } }) },
    { probeId: "ADV495_14", target: "M494", attack: "M494 abstention invariant falsified", run: () => { const c = clone(m494) as unknown as Json; (c.invariants as Json).abstentionNeverEmitsEstimate = false; return verifyM494SelectorManifest(c); } },
    { probeId: "ADV495_15", target: "M494", attack: "M494 decision counts tampered", run: () => verifyM494SelectorManifest({ ...clone(m494), decisionCounts: { ...m494.decisionCounts, ABSTAIN_FALLBACK_CPU_LIVE_DIRECT_MEASUREMENT: 0 } }) },
    { probeId: "ADV495_16", target: "M494", attack: "M494 evidenceOnly cleared", run: () => verifyM494SelectorManifest({ ...clone(m494), honesty: { ...m494.honesty, evidenceOnly: false } }) },
  ];

  const adversarialProbes: M495AdversarialProbeResult[] = probes.map((p) => {
    const v = p.run();
    return Object.freeze({
      probeId: p.probeId,
      target: p.target,
      attack: p.attack,
      rejectedFailClosed: !v.accepted,
      rejectionCodes: Object.freeze([...v.rejectionCodes]),
    });
  });
  const rejected = adversarialProbes.filter((p) => p.rejectedFailClosed).length;
  const controlAccepted =
    verifyM491LogTailManifest(clone(m491)).accepted &&
    verifyM492BenchmarkManifest(clone(m492)).accepted &&
    verifyM493NoisyCpuManifest(clone(m493)).accepted &&
    verifyM494SelectorManifest(clone(m494)).accepted;
  const allChecks = gateChecks.every((c) => c.passed);
  const allRejected = rejected === adversarialProbes.length;

  const body = {
    contract: M495_CONTRACT,
    milestone: M495_MILESTONE,
    sequence: M495_SEQUENCE,
    pass: M495_PASS,
    sourceAnchors: Object.freeze({
      m491ManifestSha256: m491.m491LogTailManifestSha256,
      m492ManifestSha256: m492.m492BenchmarkManifestSha256,
      m493ManifestSha256: m493.m493NoisyCpuManifestSha256,
      m494ManifestSha256: m494.m494SelectorManifestSha256,
    }),
    gateChecks: Object.freeze(gateChecks),
    allGateChecksPassed: allChecks,
    oodVerdicts: Object.freeze({
      overallPromotion: m492.overall.promotion,
      overallLogTailRmse: m492.overall.logTailRmse,
      perClass: Object.freeze(m492.perClass.map((c) => Object.freeze({ scopeId: c.scopeId, logTailRmse: c.logTailRmse, promotion: c.promotion }))),
      learningEvidenceCount: m492.learningEvidence.length,
    }),
    noisyCpuVerdicts: Object.freeze(m493Scopes.map((s) => Object.freeze({ scopeId: s.scopeId, logTailRmse: s.logTailRmse, promotion: s.promotion }))),
    controlProbeAccepted: controlAccepted,
    adversarialProbes: Object.freeze(adversarialProbes),
    adversarialProbeCount: adversarialProbes.length,
    adversarialRejectedCount: rejected,
    allAdversarialProbesRejected: allRejected,
    gateVerdict: allChecks && allRejected && controlAccepted ? ("PASS_FAIL_CLOSED" as const) : ("FAIL" as const),
    disclosures: Object.freeze([
      "Out-of-range extrapolation verdicts are carried forward exactly as measured by M492, including every NOT_PROMOTED scope.",
      "Noisy-CPU contention and unseen mixes are synthetic deterministic stress inputs, not customer-host measurements.",
      "All results remain SIMULATION_ONLY with evidenceOnly: true and canOverrideCpuGate: false; customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN; acquisition gate remains LOCKED (0 of 5).",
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
    honestyFooter: M495_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  return Object.freeze({ ...body, m495Pass1GateManifestSha256: sha256Json(body) });
}

export function verifyM495Pass1GateManifest(candidate: unknown): M495Verification {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m495Pass1GateManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== sha256Json(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = runM495Pass1GeneralizationGate();
  if (claimed !== live.m495Pass1GateManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  const h = isRecord(candidate.honesty) ? candidate.honesty : {};
  if (h.canOverrideCpuGate !== false || h.evidenceOnly !== true || h.modelMode !== "SIMULATION_ONLY") {
    codes.push("REJECTED_BOUNDARY_DISHONEST");
  }
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
