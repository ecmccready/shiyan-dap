/**
 * M269 - Unified Reference-Envelope Calibration Fix (Dual-Envelope Comparative Metric).
 * PR 2 of 20 in the M268-M287 Recursive Self-Advancement rollout.
 *
 * Two verified modules on origin/main publish "Relative VC" against two different
 * reference denominators:
 *
 *   M263 (reproducible-baselines)  - STRUCTURED_SCHEDULE_M253_UNIT_ENVELOPE:
 *     envelope cost = m253BaselineJ * (m254StructuredUnits / m254BaselineUnits)
 *     i.e. the M254 structured-schedule cost expressed in M253 CPU cost-model units.
 *
 *   M267 (independent-evidence-pack) - STRUCTURED_SCHEDULE_NATIVE_M254_UNIT_ENVELOPE:
 *     envelope cost = m254StructuredUnits
 *     i.e. the same M254 structured-schedule cost in its native M254 deterministic
 *     benchmark model units (unscaled). Note: this is the M254 STRUCTURED schedule,
 *     not the M254 unoptimized baseline schedule.
 *
 * Both envelopes describe the same M254 structured reference schedule; they differ
 * only by the per-class unit scale s = m253BaselineJ / m254BaselineUnits. Therefore
 *   envelopeConversionFactor = nativeCost / scaledCost = 1 / s
 *                            = m254BaselineUnits / m253BaselineJ
 * and, for verified classes,
 *   relativeVC_native ~= relativeVC_scaled * envelopeConversionFactor.
 *
 * This module imports the live M263, M267 and M254 outputs, places both published
 * figures side by side under unambiguous envelope names, verifies the algebraic
 * bridge, and rejects comparative claims that mix envelopes or use mismatched
 * denominators (fail closed).
 *
 * All figures are deterministic CPU cost-model units. Neither envelope is a
 * measured GPU / Blackwell number. Customer savings remain
 * UNMEASURED_UNTIL_CUSTOMER_RUN. Pure computation: no writes, no network.
 */

import { hashOf } from "../aethel-v1/sha256";
import {
  M253_HONESTY_FOOTER,
  WORKLOAD_CLASSES,
  type WorkloadClass,
} from "../production-execution/recursive-cost-harness";
import { runBlackwellReferenceSuite } from "../production-execution/blackwell-reference-suite";
import {
  runVirtualCompetitivenessBaselines,
  verifyBaselineManifestSeal,
  verifyBaselineRecordSeal,
} from "../virtual-competitiveness/reproducible-baselines";
import {
  buildIndependentEvidencePack,
  verifyIndependentEvidencePack,
} from "../virtual-competitiveness/independent-evidence-pack";

export const M269_CONTRACT = "aethel.self-advancement.reference-envelope-calibration/1" as const;
export const M269_MILESTONE = "M269" as const;
export const M269_SCHEMA_VERSION = "m269-reference-envelope-calibration-v1" as const;
export const M269_HONESTY_FOOTER = M253_HONESTY_FOOTER;

export const EXPECTED_M263_BASELINE_MANIFEST_SHA256 =
  "31ef3f8e95f86c337264a5c59a9f5dbaef8ff84668f0db7e930c6d4c049b1ff5" as const;
export const EXPECTED_M267_EVIDENCE_PACK_SHA256 =
  "01c0403c8b67dc11d37dc0231bfddfbaeaababf2a1e02583843b3a5172677308" as const;

export type ReferenceEnvelopeId =
  | "STRUCTURED_SCHEDULE_M253_UNIT_ENVELOPE"
  | "STRUCTURED_SCHEDULE_NATIVE_M254_UNIT_ENVELOPE";

export const SCALED_ENVELOPE_ID: ReferenceEnvelopeId = "STRUCTURED_SCHEDULE_M253_UNIT_ENVELOPE";
export const NATIVE_ENVELOPE_ID: ReferenceEnvelopeId = "STRUCTURED_SCHEDULE_NATIVE_M254_UNIT_ENVELOPE";

function roundTo(value: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

function positiveFinite(v: number): boolean {
  return typeof v === "number" && Number.isFinite(v) && v > 0;
}

export interface ReferenceEnvelopeDescriptor {
  readonly envelopeId: ReferenceEnvelopeId;
  readonly publishedBy: "M263" | "M267";
  readonly sourceModule: string;
  readonly denominatorSource: "M254_STRUCTURED_SCHEDULE";
  readonly denominatorUnits:
    | "M253_DETERMINISTIC_CPU_COST_MODEL_UNITS"
    | "M254_DETERMINISTIC_CPU_BENCHMARK_MODEL_UNITS";
  readonly derivation: string;
  readonly referenceEnvelopeStatus: "MODELED_REFERENCE_ENVELOPE_NOT_MEASURED_GPU";
  readonly role: "REFERENCE_ENVELOPE_NOT_IMITATION";
}

export const REFERENCE_ENVELOPE_DESCRIPTORS: readonly ReferenceEnvelopeDescriptor[] = Object.freeze([
  Object.freeze({
    envelopeId: SCALED_ENVELOPE_ID,
    publishedBy: "M263" as const,
    sourceModule: "src/lib/virtual-competitiveness/reproducible-baselines.ts",
    denominatorSource: "M254_STRUCTURED_SCHEDULE" as const,
    denominatorUnits: "M253_DETERMINISTIC_CPU_COST_MODEL_UNITS" as const,
    derivation:
      "envelopeCostUnits = m253BaselineJ * (m254StructuredUnits / m254BaselineUnits); relativeVC = optimizedVC / (1 / envelopeCostUnits)",
    referenceEnvelopeStatus: "MODELED_REFERENCE_ENVELOPE_NOT_MEASURED_GPU" as const,
    role: "REFERENCE_ENVELOPE_NOT_IMITATION" as const,
  }),
  Object.freeze({
    envelopeId: NATIVE_ENVELOPE_ID,
    publishedBy: "M267" as const,
    sourceModule: "src/lib/virtual-competitiveness/independent-evidence-pack.ts",
    denominatorSource: "M254_STRUCTURED_SCHEDULE" as const,
    denominatorUnits: "M254_DETERMINISTIC_CPU_BENCHMARK_MODEL_UNITS" as const,
    derivation:
      "envelopeCostUnits = m254StructuredUnits; relativeVC = round6(optimizedVC) / round6(1 / envelopeCostUnits)",
    referenceEnvelopeStatus: "MODELED_REFERENCE_ENVELOPE_NOT_MEASURED_GPU" as const,
    role: "REFERENCE_ENVELOPE_NOT_IMITATION" as const,
  }),
]);

export interface EnvelopeView {
  readonly envelopeId: ReferenceEnvelopeId;
  readonly envelopeCostUnits: number;
  readonly publishedRelativeVC: number;
  /** envelopeCostUnits / optimizedJ: the unrounded Relative VC implied by the denominator. */
  readonly impliedRelativeVC: number;
  /** |published - implied| / implied. */
  readonly publishedRoundingDeviation: number;
}

export interface DualEnvelopeClassRecord {
  readonly classId: WorkloadClass;
  readonly baselineJ: number;
  readonly optimizedJ: number;
  readonly exactnessVerified: boolean;
  readonly m253ArtifactDigestSha256: string;
  readonly m254BenchmarkDigestSha256: string;
  readonly sameUnderlyingCpuLiveRun: boolean;
  readonly m254BaselineUnits: number;
  readonly m254StructuredUnits: number;
  readonly unitScaleM253JPerM254Unit: number;
  readonly scaledEnvelope: EnvelopeView;
  readonly nativeEnvelope: EnvelopeView;
  /** nativeCost / scaledCost. */
  readonly envelopeConversionFactor: number;
  /** m254BaselineUnits / m253BaselineJ (algebraic bridge, independent of published Relative VC). */
  readonly algebraicBridgeFactor: number;
  readonly bridgeConsistent: boolean;
  /** native published Relative VC / scaled published Relative VC. */
  readonly publishedRelativeVcRatio: number;
  /** M267 formula replay: round6(optimizedVC) / round6(1 / nativeCost). */
  readonly replayedNativePublishedRelativeVC: number;
  /** M263 formula replay: round6(optimizedVC / referenceEnvelopeVC). */
  readonly replayedScaledPublishedRelativeVC: number;
  readonly publishedValuesReplayedExactly: boolean;
  /** impliedNativeRelativeVC / impliedScaledRelativeVC (equals envelopeConversionFactor when consistent). */
  readonly impliedRelativeVcRatio: number;
  readonly recordSha256: string;
}

export type ClaimRejectionReason =
  | "UNKNOWN_CLASS"
  | "UNKNOWN_ENVELOPE"
  | "MIXED_ENVELOPE_COMPARISON"
  | "DENOMINATOR_ENVELOPE_MISMATCH"
  | "VALUE_DOES_NOT_MATCH_DECLARED_ENVELOPE"
  | "UNVERIFIED_OUTCOME";

export interface RelativeVcClaim {
  readonly classId: string;
  /** Envelope the numerator (shiyan VC) cost is expressed in. */
  readonly numeratorCostEnvelopeId: string;
  /** Envelope whose denominator the claim divides by. */
  readonly denominatorEnvelopeId: string;
  /** Envelope the claim says its value belongs to. */
  readonly declaredEnvelopeId: string;
  readonly claimedRelativeVC: number;
  readonly exactnessVerified?: boolean;
}

export interface RelativeVcClaimVerdict {
  readonly claim: RelativeVcClaim;
  readonly accepted: boolean;
  readonly rejectionReasons: readonly ClaimRejectionReason[];
  readonly expectedRelativeVC: number | null;
}

export interface DenominatorMisuseProbeCase {
  readonly label: string;
  readonly verdict: RelativeVcClaimVerdict;
  readonly expectAccepted: boolean;
  readonly behavedAsExpected: boolean;
}

export interface ReferenceEnvelopeCalibrationBody {
  readonly schemaVersion: typeof M269_SCHEMA_VERSION;
  readonly contract: typeof M269_CONTRACT;
  readonly milestone: typeof M269_MILESTONE;
  readonly firstVertical: "COMPUTE_SILICON";
  readonly substrate: "CPU_LIVE";
  readonly envelopes: readonly ReferenceEnvelopeDescriptor[];
  readonly classCount: number;
  readonly classes: readonly DualEnvelopeClassRecord[];
  readonly aggregate: {
    readonly meanScaledEnvelopeRelativeVC: number;
    readonly meanNativeEnvelopeRelativeVC: number;
    readonly meanEnvelopeConversionFactor: number;
    readonly ratioOfMeans: number;
    readonly allBridgeConsistent: boolean;
    readonly allPublishedValuesReplayedExactly: boolean;
  readonly allImpliedRatiosConsistent: boolean;
    readonly allSameUnderlyingCpuLiveRun: boolean;
    readonly costModelUnitsOnly: true;
    readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  };
  readonly denominatorMisuseProbes: {
    readonly cases: readonly DenominatorMisuseProbeCase[];
    readonly allBehavedAsExpected: boolean;
  };
  readonly upstream: {
    readonly m263BaselineManifestSha256: string;
    readonly m263BaselineManifestSealVerified: boolean;
    readonly m267EvidencePackSha256: string;
    readonly m267EvidencePackVerified: boolean;
    readonly m254SuiteManifestSha256: string;
    readonly m263AnchoredM254SuiteManifestSha256: string;
    readonly m267AnchoredM254SuiteManifestSha256: string;
    readonly upstreamAnchorsConsistent: boolean;
  };
  readonly canonicalConvention: {
    readonly dualEnvelopeView: true;
    readonly reportBothEnvelopesWithIds: true;
    readonly crossEnvelopeComparisonAllowed: false;
    readonly note: string;
  };
  readonly virtualSiliconEvidence: {
    readonly mode: "SIMULATION_ONLY";
    readonly evidenceOnly: true;
    readonly canOverrideCpuGate: false;
  };
  readonly honestyPosture: {
    readonly executionSubstrate: "CPU_LIVE";
    readonly gpuTpuStatus: "NOT_AVAILABLE";
    readonly virtualSiliconMode: "SIMULATION_ONLY";
    readonly referenceEnvelopeStatus: "MODELED_REFERENCE_ENVELOPE_NOT_MEASURED_GPU";
    readonly fourDScpStatus: "STUB_ONLY";
    readonly physicalChipStatus: "NOT_ESTABLISHED";
    readonly physicalBoardStatus: "needs real board";
    readonly claimedAchievedSavings: false;
    readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    readonly acquisitionGate: "LOCKED (0 of 5)";
  };
  readonly honestyFooter: typeof M269_HONESTY_FOOTER;
}

export interface ReferenceEnvelopeCalibrationManifest extends ReferenceEnvelopeCalibrationBody {
  readonly calibrationEnvelopeManifestSha256: string;
}

const REL_TOL = 1e-6;
/** M267 rounds VC values to 6 decimals (~1e-5 magnitude), so published values carry up to ~10% rounding. */

function close(a: number, b: number, relTol: number): boolean {
  if (!positiveFinite(a) || !positiveFinite(b)) return false;
  return Math.abs(a - b) / Math.abs(b) <= relTol;
}

interface UpstreamSnapshot {
  readonly m263: ReturnType<typeof runVirtualCompetitivenessBaselines>;
  readonly m267: ReturnType<typeof buildIndependentEvidencePack>;
  readonly m254: ReturnType<typeof runBlackwellReferenceSuite>;
}

function loadUpstream(): UpstreamSnapshot {
  return {
    m263: runVirtualCompetitivenessBaselines(),
    m267: buildIndependentEvidencePack(),
    m254: runBlackwellReferenceSuite(),
  };
}

function buildClassRecord(up: UpstreamSnapshot, classId: WorkloadClass): DualEnvelopeClassRecord {
  const a = up.m263.classes.find((c) => c.classId === classId);
  const b = up.m267.classes.find((c) => c.classId === classId);
  const r = up.m254.classes.find((c) => c.classId === classId);
  if (!a || !b || !r) throw new Error(`Missing upstream result for workload class "${classId}".`);

  const baselineJ = a.baselineJ;
  const optimizedJ = a.optimizedJ;
  const m254BaselineUnits = r.deterministicBenchmarkUnits.baselineUnits;
  const m254StructuredUnits = r.deterministicBenchmarkUnits.structuredUnits;

  const sameUnderlyingCpuLiveRun =
    a.baselineJ === b.baselineJ &&
    a.optimizedJ === b.optimizedJ &&
    a.m253ArtifactDigestSha256 === b.m253ArtifactDigestSha256 &&
    a.referenceEnvelope.benchmarkDigestSha256 === b.m254BenchmarkDigestSha256 &&
    r.benchmarkDigestSha256 === b.m254BenchmarkDigestSha256 &&
    a.stateSignatureSha256 === b.stateSignatureSha256 &&
    verifyBaselineRecordSeal(a);

  const scaledCost = a.referenceEnvelopeCostUnits;
  const nativeCost = b.referenceEnvelopeCostUnits;
  const scaledImplied = positiveFinite(optimizedJ) ? scaledCost / optimizedJ : 0;
  const nativeImplied = positiveFinite(optimizedJ) ? nativeCost / optimizedJ : 0;

  const scaledEnvelope: EnvelopeView = Object.freeze({
    envelopeId: SCALED_ENVELOPE_ID,
    envelopeCostUnits: scaledCost,
    publishedRelativeVC: a.relativeVC,
    impliedRelativeVC: roundTo(scaledImplied, 9),
    publishedRoundingDeviation: scaledImplied > 0 ? roundTo(Math.abs(a.relativeVC - scaledImplied) / scaledImplied, 9) : 1,
  });
  const nativeEnvelope: EnvelopeView = Object.freeze({
    envelopeId: NATIVE_ENVELOPE_ID,
    envelopeCostUnits: nativeCost,
    publishedRelativeVC: b.relativeVC,
    impliedRelativeVC: roundTo(nativeImplied, 9),
    publishedRoundingDeviation: nativeImplied > 0 ? roundTo(Math.abs(b.relativeVC - nativeImplied) / nativeImplied, 9) : 1,
  });

  const unitScale = positiveFinite(m254BaselineUnits) ? baselineJ / m254BaselineUnits : 0;
  const envelopeConversionFactor = positiveFinite(scaledCost) ? nativeCost / scaledCost : 0;
  const algebraicBridgeFactor = positiveFinite(baselineJ) ? m254BaselineUnits / baselineJ : 0;
  const bridgeConsistent =
    close(envelopeConversionFactor, algebraicBridgeFactor, REL_TOL) &&
    close(nativeCost, m254StructuredUnits, REL_TOL) &&
    close(scaledCost, baselineJ * (m254StructuredUnits / m254BaselineUnits), REL_TOL);

  const publishedRelativeVcRatio = positiveFinite(a.relativeVC) ? b.relativeVC / a.relativeVC : 0;
  const impliedRelativeVcRatio = positiveFinite(scaledImplied) ? nativeImplied / scaledImplied : 0;
  const verified = a.exactnessVerified && a.monotoneGatePassed && b.exactnessVerified && b.monotoneGatePassed;

  // Replay each module's own published formula from the shared underlying values.
  const round6 = (v: number): number => roundTo(v, 6);
  const replayedScaled =
    positiveFinite(a.optimizedVC) && positiveFinite(a.referenceEnvelopeVC)
      ? round6(a.optimizedVC / a.referenceEnvelopeVC)
      : 0;
  const bOptVc = b.exactnessVerified && b.optimizedJ > 0 ? round6(1 / b.optimizedJ) : 0;
  const bRefVc = nativeCost > 0 ? round6(1 / round6(nativeCost)) : 0;
  const replayedNative = b.exactnessVerified && bRefVc > 0 ? round6(bOptVc / bRefVc) : 0;
  const publishedValuesReplayedExactly =
    verified && replayedScaled === a.relativeVC && replayedNative === b.relativeVC;
  const payload = {
    classId,
    baselineJ,
    optimizedJ,
    exactnessVerified: verified,
    m253ArtifactDigestSha256: a.m253ArtifactDigestSha256,
    m254BenchmarkDigestSha256: r.benchmarkDigestSha256,
    sameUnderlyingCpuLiveRun,
    m254BaselineUnits,
    m254StructuredUnits,
    unitScaleM253JPerM254Unit: roundTo(unitScale, 12),
    scaledEnvelope,
    nativeEnvelope,
    envelopeConversionFactor: roundTo(envelopeConversionFactor, 9),
    algebraicBridgeFactor: roundTo(algebraicBridgeFactor, 9),
    bridgeConsistent,
    publishedRelativeVcRatio: roundTo(publishedRelativeVcRatio, 9),
    replayedNativePublishedRelativeVC: replayedNative,
    replayedScaledPublishedRelativeVC: replayedScaled,
    publishedValuesReplayedExactly,
    impliedRelativeVcRatio: roundTo(impliedRelativeVcRatio, 9),
  };
  return Object.freeze({ ...payload, recordSha256: hashOf(payload) });
}

function isEnvelopeId(v: string): v is ReferenceEnvelopeId {
  return v === SCALED_ENVELOPE_ID || v === NATIVE_ENVELOPE_ID;
}

/** Pure, fail-closed guard for any comparative Relative VC claim. */
export function evaluateRelativeVcClaim(
  claim: RelativeVcClaim,
  records: readonly DualEnvelopeClassRecord[],
): RelativeVcClaimVerdict {
  const reasons: ClaimRejectionReason[] = [];
  const rec = records.find((c) => c.classId === claim.classId);
  if (!rec) reasons.push("UNKNOWN_CLASS");
  if (
    !isEnvelopeId(claim.numeratorCostEnvelopeId) ||
    !isEnvelopeId(claim.denominatorEnvelopeId) ||
    !isEnvelopeId(claim.declaredEnvelopeId)
  ) {
    reasons.push("UNKNOWN_ENVELOPE");
  }
  if (claim.numeratorCostEnvelopeId !== claim.denominatorEnvelopeId) {
    reasons.push("MIXED_ENVELOPE_COMPARISON");
  }
  if (claim.denominatorEnvelopeId !== claim.declaredEnvelopeId) {
    reasons.push("DENOMINATOR_ENVELOPE_MISMATCH");
  }
  if (claim.exactnessVerified === false || (rec && !rec.exactnessVerified)) {
    reasons.push("UNVERIFIED_OUTCOME");
  }
  let expected: number | null = null;
  if (rec && isEnvelopeId(claim.declaredEnvelopeId)) {
    expected =
      claim.declaredEnvelopeId === SCALED_ENVELOPE_ID
        ? rec.scaledEnvelope.publishedRelativeVC
        : rec.nativeEnvelope.publishedRelativeVC;
    if (reasons.length === 0 && claim.claimedRelativeVC !== expected) {
      reasons.push("VALUE_DOES_NOT_MATCH_DECLARED_ENVELOPE");
    }
  }
  return Object.freeze({
    claim: Object.freeze({ ...claim }),
    accepted: reasons.length === 0,
    rejectionReasons: Object.freeze(reasons),
    expectedRelativeVC: expected,
  });
}

function runDenominatorMisuseProbes(records: readonly DualEnvelopeClassRecord[]): {
  cases: readonly DenominatorMisuseProbeCase[];
  allBehavedAsExpected: boolean;
} {
  const first = records[0];
  const cls = first ? first.classId : "matrix-mult";
  const scaled = first ? first.scaledEnvelope.publishedRelativeVC : 0;
  const native = first ? first.nativeEnvelope.publishedRelativeVC : 0;
  const probes: ReadonlyArray<{ label: string; claim: RelativeVcClaim; expectAccepted: boolean }> = [
    {
      label: "VALID_SCALED_ENVELOPE_CLAIM",
      claim: { classId: cls, numeratorCostEnvelopeId: SCALED_ENVELOPE_ID, denominatorEnvelopeId: SCALED_ENVELOPE_ID, declaredEnvelopeId: SCALED_ENVELOPE_ID, claimedRelativeVC: scaled },
      expectAccepted: true,
    },
    {
      label: "VALID_NATIVE_ENVELOPE_CLAIM",
      claim: { classId: cls, numeratorCostEnvelopeId: NATIVE_ENVELOPE_ID, denominatorEnvelopeId: NATIVE_ENVELOPE_ID, declaredEnvelopeId: NATIVE_ENVELOPE_ID, claimedRelativeVC: native },
      expectAccepted: true,
    },
    {
      label: "MIXED_NUMERATOR_SCALED_DENOMINATOR_NATIVE",
      claim: { classId: cls, numeratorCostEnvelopeId: SCALED_ENVELOPE_ID, denominatorEnvelopeId: NATIVE_ENVELOPE_ID, declaredEnvelopeId: NATIVE_ENVELOPE_ID, claimedRelativeVC: native },
      expectAccepted: false,
    },
    {
      label: "NATIVE_VALUE_DECLARED_AS_SCALED_ENVELOPE",
      claim: { classId: cls, numeratorCostEnvelopeId: SCALED_ENVELOPE_ID, denominatorEnvelopeId: SCALED_ENVELOPE_ID, declaredEnvelopeId: SCALED_ENVELOPE_ID, claimedRelativeVC: native },
      expectAccepted: false,
    },
    {
      label: "SCALED_VALUE_DECLARED_AS_NATIVE_ENVELOPE",
      claim: { classId: cls, numeratorCostEnvelopeId: NATIVE_ENVELOPE_ID, denominatorEnvelopeId: NATIVE_ENVELOPE_ID, declaredEnvelopeId: NATIVE_ENVELOPE_ID, claimedRelativeVC: scaled },
      expectAccepted: false,
    },
    {
      label: "DENOMINATOR_DECLARED_ENVELOPE_MISMATCH",
      claim: { classId: cls, numeratorCostEnvelopeId: NATIVE_ENVELOPE_ID, denominatorEnvelopeId: NATIVE_ENVELOPE_ID, declaredEnvelopeId: SCALED_ENVELOPE_ID, claimedRelativeVC: scaled },
      expectAccepted: false,
    },
    {
      label: "UNKNOWN_ENVELOPE_ID",
      claim: { classId: cls, numeratorCostEnvelopeId: "UNLABELED_REFERENCE_ENVELOPE", denominatorEnvelopeId: "UNLABELED_REFERENCE_ENVELOPE", declaredEnvelopeId: "UNLABELED_REFERENCE_ENVELOPE", claimedRelativeVC: scaled },
      expectAccepted: false,
    },
    {
      label: "UNKNOWN_CLASS_ID",
      claim: { classId: "unknown-class", numeratorCostEnvelopeId: SCALED_ENVELOPE_ID, denominatorEnvelopeId: SCALED_ENVELOPE_ID, declaredEnvelopeId: SCALED_ENVELOPE_ID, claimedRelativeVC: scaled },
      expectAccepted: false,
    },
    {
      label: "UNVERIFIED_OUTCOME",
      claim: { classId: cls, numeratorCostEnvelopeId: SCALED_ENVELOPE_ID, denominatorEnvelopeId: SCALED_ENVELOPE_ID, declaredEnvelopeId: SCALED_ENVELOPE_ID, claimedRelativeVC: scaled, exactnessVerified: false },
      expectAccepted: false,
    },
  ];
  const cases = probes.map((p) => {
    const verdict = evaluateRelativeVcClaim(p.claim, records);
    return Object.freeze({
      label: p.label,
      verdict,
      expectAccepted: p.expectAccepted,
      behavedAsExpected: verdict.accepted === p.expectAccepted,
    });
  });
  return { cases: Object.freeze(cases), allBehavedAsExpected: cases.every((c) => c.behavedAsExpected) };
}

export function buildReferenceEnvelopeCalibration(): ReferenceEnvelopeCalibrationManifest {
  const up = loadUpstream();
  const classes = WORKLOAD_CLASSES.map((c) => buildClassRecord(up, c));
  const n = classes.length;
  const mean = (f: (c: DualEnvelopeClassRecord) => number): number =>
    n > 0 ? roundTo(classes.reduce((acc, c) => acc + f(c), 0) / n, 6) : 0;
  const meanScaled = mean((c) => c.scaledEnvelope.publishedRelativeVC);
  const meanNative = mean((c) => c.nativeEnvelope.publishedRelativeVC);

  const m263Seal = verifyBaselineManifestSeal(up.m263);
  const m267Ver = verifyIndependentEvidencePack(up.m267);
  const anchorsConsistent =
    up.m263.upstream.m254SuiteManifestSha256 === up.m254.suiteManifestSha256 &&
    up.m267.upstreamAnchors.m254SuiteManifestSha256 === up.m254.suiteManifestSha256 &&
    up.m263.upstream.m253HarnessManifestSha256 === up.m267.upstreamAnchors.m253HarnessManifestSha256;

  const body: ReferenceEnvelopeCalibrationBody = {
    schemaVersion: M269_SCHEMA_VERSION,
    contract: M269_CONTRACT,
    milestone: M269_MILESTONE,
    firstVertical: "COMPUTE_SILICON",
    substrate: "CPU_LIVE",
    envelopes: REFERENCE_ENVELOPE_DESCRIPTORS,
    classCount: n,
    classes: Object.freeze(classes),
    aggregate: Object.freeze({
      meanScaledEnvelopeRelativeVC: meanScaled,
      meanNativeEnvelopeRelativeVC: meanNative,
      meanEnvelopeConversionFactor: mean((c) => c.envelopeConversionFactor),
      ratioOfMeans: meanScaled > 0 ? roundTo(meanNative / meanScaled, 6) : 0,
      allBridgeConsistent: classes.every((c) => c.bridgeConsistent),
      allPublishedValuesReplayedExactly: classes.every((c) => c.publishedValuesReplayedExactly),
      allImpliedRatiosConsistent: classes.every((c) =>
        close(c.impliedRelativeVcRatio, c.envelopeConversionFactor, REL_TOL),
      ),
      allSameUnderlyingCpuLiveRun: classes.every((c) => c.sameUnderlyingCpuLiveRun),
      costModelUnitsOnly: true as const,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    }),
    denominatorMisuseProbes: Object.freeze(runDenominatorMisuseProbes(classes)),
    upstream: Object.freeze({
      m263BaselineManifestSha256: up.m263.baselineManifestSha256,
      m263BaselineManifestSealVerified: m263Seal,
      m267EvidencePackSha256: up.m267.evidencePackSha256,
      m267EvidencePackVerified: m267Ver.verified,
      m254SuiteManifestSha256: up.m254.suiteManifestSha256,
      m263AnchoredM254SuiteManifestSha256: up.m263.upstream.m254SuiteManifestSha256,
      m267AnchoredM254SuiteManifestSha256: up.m267.upstreamAnchors.m254SuiteManifestSha256,
      upstreamAnchorsConsistent: anchorsConsistent,
    }),
    canonicalConvention: Object.freeze({
      dualEnvelopeView: true as const,
      reportBothEnvelopesWithIds: true as const,
      crossEnvelopeComparisonAllowed: false as const,
      note: "Always report Relative VC together with its envelope id. Convert between envelopes only through envelopeConversionFactor for the same workload class.",
    }),
    virtualSiliconEvidence: Object.freeze({
      mode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
    }),
    honestyPosture: Object.freeze({
      executionSubstrate: "CPU_LIVE" as const,
      gpuTpuStatus: "NOT_AVAILABLE" as const,
      virtualSiliconMode: "SIMULATION_ONLY" as const,
      referenceEnvelopeStatus: "MODELED_REFERENCE_ENVELOPE_NOT_MEASURED_GPU" as const,
      fourDScpStatus: "STUB_ONLY" as const,
      physicalChipStatus: "NOT_ESTABLISHED" as const,
      physicalBoardStatus: "needs real board" as const,
      claimedAchievedSavings: false as const,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      acquisitionGate: "LOCKED (0 of 5)" as const,
    }),
    honestyFooter: M269_HONESTY_FOOTER,
  };
  return Object.freeze({ ...body, calibrationEnvelopeManifestSha256: hashOf(body) });
}

export function verifyReferenceEnvelopeCalibrationSeal(m: ReferenceEnvelopeCalibrationManifest): boolean {
  const rest: Record<string, unknown> = { ...m };
  delete rest.calibrationEnvelopeManifestSha256;
  return hashOf(rest) === m.calibrationEnvelopeManifestSha256;
}
