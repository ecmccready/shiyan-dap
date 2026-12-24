/**
 * M277: Sovereign Compute-Cost Audit API & Independent Reproducibility Verifier.
 *
 * Builds a read-only, deterministic Independent Reproducibility Audit Bundle that re-executes the live
 * origin/main optimization stack (M253, M254, M256, M263, M267, M268, M269, M270, M271, M272), verifies
 * double-run determinism and cross-module seal/anchor consistency, and exposes an auditor-friendly summary
 * with explicit honesty boundaries. Fail-closed independent-verifier probes are evaluated by verifyAuditBundle.
 *
 * All cost figures are deterministic CPU cost-model units, never customer savings.
 */
import { createHash } from "node:crypto";
import { hashOf } from "../aethel-v1/sha256";
import {
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  M253_CONTRACT,
  M253_HONESTY_FOOTER,
  M253_MILESTONE,
  runProductionExecutionHarness,
  type HarnessManifest,
} from "../production-execution/recursive-cost-harness";
import { runBlackwellReferenceSuite, type BlackwellReferenceSuiteManifest } from "../production-execution/blackwell-reference-suite";
import {
  buildVerifiedCostLedger,
  computeLedgerManifestSha256,
  verifyCostLedgerChain,
  type VerifiedCostLedgerManifest,
} from "../production-execution/verified-cost-ledger";
import { recomputeM253ArtifactSeal } from "../production-execution/cross-workbench-reuse";
import {
  COST_UNIT_LABEL,
  runVirtualCompetitivenessBaselines,
  verifyBaselineManifestSeal,
  type VirtualCompetitivenessBaselineManifest,
} from "../virtual-competitiveness/reproducible-baselines";
import {
  buildIndependentEvidencePack,
  verifyIndependentEvidencePack,
  type IndependentEvidencePack,
} from "../virtual-competitiveness/independent-evidence-pack";
import {
  runRecursiveSelfAdvancementEvaluation,
  verifySelfAdvancementManifestSeal,
  type SelfAdvancementManifest,
} from "./recursive-self-advancement";
import {
  NATIVE_ENVELOPE_ID,
  SCALED_ENVELOPE_ID,
  buildReferenceEnvelopeCalibration,
  verifyReferenceEnvelopeCalibrationSeal,
  type ReferenceEnvelopeCalibrationManifest,
} from "./reference-envelope-calibration";
import {
  buildWorkloadFingerprintingManifest,
  verifyWorkloadFingerprintingManifestSeal,
  type WorkloadFingerprintingManifest,
} from "./workload-fingerprinting-kernel";
import {
  runMonotoneSearchSelfControllerEvaluation,
  verifyControllerManifestSeal,
  type ControllerManifest,
} from "./monotone-search-self-controller";
import {
  runCounterfactualVsCalibrationLoop,
  verifyCounterfactualCalibrationManifestSeal,
  type CounterfactualCalibrationManifest,
} from "./counterfactual-vs-calibration-loop";

export const M277_CONTRACT = "aethel.self-advancement.self-advancement-audit-verifier/1" as const;
export const M277_MILESTONE = "M277" as const;
export const M277_SCHEMA_VERSION = "m277-sovereign-compute-cost-audit-bundle-v1" as const;
export const M277_SEQUENCE = "M268-M287 Recursive Self-Advancement Rollout" as const;
export const M277_HONESTY_FOOTER = M253_HONESTY_FOOTER;
export const M277_COST_UNIT_LABEL = COST_UNIT_LABEL;
export const M277_AUDIT_ROUTE = "/api/v1/orchestrator/self-advancement-audit" as const;

export const REQUIRED_ANCHOR_MILESTONES = Object.freeze([
  "M253",
  "M254",
  "M256",
  "M263",
  "M267",
  "M268",
  "M269",
  "M270",
  "M271",
  "M272",
] as const);
export type AnchorMilestone = (typeof REQUIRED_ANCHOR_MILESTONES)[number];

const HEX64 = /^[0-9a-f]{64}$/;


function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// ---------------------------------------------------------------------------
// Seal recomputation for upstream modules that do not export a seal verifier
// ---------------------------------------------------------------------------

/** Recompute the M253 harness manifest seal from its sealed payload. */
export function recomputeM253HarnessSeal(h: HarnessManifest): string {
  return hashOf({
    contract: M253_CONTRACT,
    milestone: M253_MILESTONE,
    planes: h.planes,
    artifactDigests: h.artifacts.map((a) => a.artifactDigestSha256),
    stateSignatures: h.artifacts.map((a) => a.stateSignatureSha256),
    honestyFooter: h.honestyFooter,
  });
}

/** M254 seals with compact key-sorted JSON (no whitespace); replicate that canonicalization exactly. */
function m254StableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => m254StableStringify(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + m254StableStringify(obj[k])).join(",") + "}";
}

/** Recompute the M254 suite manifest seal (live class timings are excluded from the seal). */
export function recomputeM254SuiteSeal(s: BlackwellReferenceSuiteManifest): string {
  const rest: Record<string, unknown> = { ...s };
  delete rest.suiteManifestSha256;
  rest.classes = s.classes.map((c) => {
    const copy: Record<string, unknown> = { ...c };
    delete copy.liveCpuTimingMs;
    return copy;
  });
  return createHash("sha256").update(m254StableStringify(rest)).digest("hex");
}

/** Recompute the M256 ledger manifest seal (live timings are excluded from the seal). */
export function recomputeM256LedgerSeal(l: VerifiedCostLedgerManifest): string {
  const { ledgerManifestSha256, liveCpuSummaryMs, ...body } = l;
  void ledgerManifestSha256;
  void liveCpuSummaryMs;
  return computeLedgerManifestSha256(body);
}

// ---------------------------------------------------------------------------
// Anchors
// ---------------------------------------------------------------------------

export interface AnchorRecord {
  readonly milestone: AnchorMilestone;
  readonly modulePath: string;
  readonly digestField: string;
  readonly run1DigestSha256: string;
  readonly run2DigestSha256: string;
  readonly doubleRunDeterministic: boolean;
  readonly sealVerified: boolean;
  readonly upstreamConsistent: boolean;
  readonly consistencyChecks: readonly { readonly label: string; readonly ok: boolean }[];
  readonly anchored: boolean;
}

interface StackRun {
  readonly m253: HarnessManifest;
  readonly m254: BlackwellReferenceSuiteManifest;
  readonly m256: VerifiedCostLedgerManifest;
  readonly m263: VirtualCompetitivenessBaselineManifest;
  readonly m267: IndependentEvidencePack;
  readonly m268: SelfAdvancementManifest;
  readonly m269: ReferenceEnvelopeCalibrationManifest;
  readonly m270: WorkloadFingerprintingManifest;
  readonly m271: ControllerManifest;
  readonly m272: CounterfactualCalibrationManifest;
}

function runStack(): StackRun {
  return {
    m253: runProductionExecutionHarness(),
    m254: runBlackwellReferenceSuite(),
    m256: buildVerifiedCostLedger(),
    m263: runVirtualCompetitivenessBaselines(),
    m267: buildIndependentEvidencePack(),
    m268: runRecursiveSelfAdvancementEvaluation(),
    m269: buildReferenceEnvelopeCalibration(),
    m270: buildWorkloadFingerprintingManifest(),
    m271: runMonotoneSearchSelfControllerEvaluation().manifest,
    m272: runCounterfactualVsCalibrationLoop(),
  };
}

function chk(label: string, ok: boolean): { readonly label: string; readonly ok: boolean } {
  return Object.freeze({ label, ok });
}

function anchorsFor(r1: StackRun, r2: StackRun): readonly AnchorRecord[] {
  const m253d = r1.m253.harnessManifestSha256;
  const m254d = r1.m254.suiteManifestSha256;
  const m263d = r1.m263.baselineManifestSha256;
  const m267d = r1.m267.evidencePackSha256;

  const mk = (
    milestone: AnchorMilestone,
    modulePath: string,
    digestField: string,
    d1: string,
    d2: string,
    sealVerified: boolean,
    consistencyChecks: readonly { readonly label: string; readonly ok: boolean }[],
  ): AnchorRecord => {
    const doubleRunDeterministic = HEX64.test(d1) && d1 === d2;
    const upstreamConsistent = consistencyChecks.every((c) => c.ok);
    return Object.freeze({
      milestone,
      modulePath,
      digestField,
      run1DigestSha256: d1,
      run2DigestSha256: d2,
      doubleRunDeterministic,
      sealVerified,
      upstreamConsistent,
      consistencyChecks: Object.freeze([...consistencyChecks]),
      anchored: doubleRunDeterministic && sealVerified && upstreamConsistent,
    });
  };

  const m253Seals = r1.m253.artifacts.filter((a) => recomputeM253ArtifactSeal(a) === a.artifactDigestSha256).length;
  const ledgerChain = verifyCostLedgerChain(r1.m256);

  return Object.freeze([
    mk(
      "M253",
      "src/lib/production-execution/recursive-cost-harness.ts",
      "harnessManifestSha256",
      m253d,
      r2.m253.harnessManifestSha256,
      recomputeM253HarnessSeal(r1.m253) === m253d,
      [
        chk("all M253 artifact seals recomputed", m253Seals === r1.m253.artifacts.length && m253Seals > 0),
        chk("all M253 artifacts exact", r1.m253.artifacts.every((a) => a.exactnessVerified === true)),
        chk("all M253 artifacts monotone", r1.m253.artifacts.every((a) => a.monotoneInvariantHeld === true)),
      ],
    ),
    mk(
      "M254",
      "src/lib/production-execution/blackwell-reference-suite.ts",
      "suiteManifestSha256",
      m254d,
      r2.m254.suiteManifestSha256,
      recomputeM254SuiteSeal(r1.m254) === m254d,
      [chk("all M254 classes exact", r1.m254.allExactnessVerified === true)],
    ),
    mk(
      "M256",
      "src/lib/production-execution/verified-cost-ledger.ts",
      "ledgerManifestSha256",
      r1.m256.ledgerManifestSha256,
      r2.m256.ledgerManifestSha256,
      recomputeM256LedgerSeal(r1.m256) === r1.m256.ledgerManifestSha256 && ledgerChain.valid === true,
      [
        chk("ledger binds live M253 harness", r1.m256.upstreamBindings.m253HarnessManifestSha256 === m253d),
        chk("ledger binds live M254 suite", r1.m256.upstreamBindings.m254SuiteManifestSha256 === m254d),
      ],
    ),
    mk(
      "M263",
      "src/lib/virtual-competitiveness/reproducible-baselines.ts",
      "baselineManifestSha256",
      m263d,
      r2.m263.baselineManifestSha256,
      verifyBaselineManifestSeal(r1.m263),
      [
        chk("M263 binds live M253 harness", r1.m263.upstream.m253HarnessManifestSha256 === m253d),
        chk("M263 binds live M254 suite", r1.m263.upstream.m254SuiteManifestSha256 === m254d),
      ],
    ),
    mk(
      "M267",
      "src/lib/virtual-competitiveness/independent-evidence-pack.ts",
      "evidencePackSha256",
      m267d,
      r2.m267.evidencePackSha256,
      verifyIndependentEvidencePack(r1.m267).verified === true,
      [
        chk("M267 binds live M253 harness", r1.m267.upstreamAnchors.m253HarnessManifestSha256 === m253d),
        chk("M267 binds live M254 suite", r1.m267.upstreamAnchors.m254SuiteManifestSha256 === m254d),
      ],
    ),
    mk(
      "M268",
      "src/lib/self-advancement/recursive-self-advancement.ts",
      "advancementManifestSha256",
      r1.m268.advancementManifestSha256,
      r2.m268.advancementManifestSha256,
      verifySelfAdvancementManifestSeal(r1.m268),
      [
        chk("M268 binds live M253 harness", r1.m268.upstream.m253HarnessManifestSha256 === m253d),
        chk("M268 binds live M263 baseline", r1.m268.upstream.m263BaselineManifestSha256 === m263d),
        chk("M268 M263 seal valid", r1.m268.upstream.m263BaselineManifestSealValid === true),
      ],
    ),
    mk(
      "M269",
      "src/lib/self-advancement/reference-envelope-calibration.ts",
      "calibrationEnvelopeManifestSha256",
      r1.m269.calibrationEnvelopeManifestSha256,
      r2.m269.calibrationEnvelopeManifestSha256,
      verifyReferenceEnvelopeCalibrationSeal(r1.m269),
      [
        chk("M269 binds live M263 baseline", r1.m269.upstream.m263BaselineManifestSha256 === m263d),
        chk("M269 binds live M267 evidence pack", r1.m269.upstream.m267EvidencePackSha256 === m267d),
        chk("M269 binds live M254 suite", r1.m269.upstream.m254SuiteManifestSha256 === m254d),
        chk("M269 upstream anchors consistent", r1.m269.upstream.upstreamAnchorsConsistent === true),
      ],
    ),
    mk(
      "M270",
      "src/lib/self-advancement/workload-fingerprinting-kernel.ts",
      "fingerprintManifestSha256",
      r1.m270.fingerprintManifestSha256,
      r2.m270.fingerprintManifestSha256,
      verifyWorkloadFingerprintingManifestSeal(r1.m270),
      [
        chk("M270 binds live M253 harness", r1.m270.upstream.m253HarnessManifestSha256 === m253d),
        chk("M270 binds live M254 suite", r1.m270.upstream.m254SuiteManifestSha256 === m254d),
        chk("M270 upstream seals verified", r1.m270.upstream.allUpstreamSealsVerified === true),
      ],
    ),
    mk(
      "M271",
      "src/lib/self-advancement/monotone-search-self-controller.ts",
      "controllerManifestSha256",
      r1.m271.controllerManifestSha256,
      r2.m271.controllerManifestSha256,
      verifyControllerManifestSeal(r1.m271),
      [
        chk("M271 binds live M253 harness", r1.m271.upstream.m253HarnessManifestSha256 === m253d),
        chk("M271 binds live M254 suite", r1.m271.upstream.m254SuiteManifestSha256 === m254d),
        chk("M271 binds live M263 baseline", r1.m271.upstream.m263BaselineManifestSha256 === m263d),
        chk("M271 upstream seals verified", r1.m271.upstream.allUpstreamSealsVerified === true),
      ],
    ),
    mk(
      "M272",
      "src/lib/self-advancement/counterfactual-vs-calibration-loop.ts",
      "counterfactualCalibrationManifestSha256",
      r1.m272.counterfactualCalibrationManifestSha256,
      r2.m272.counterfactualCalibrationManifestSha256,
      verifyCounterfactualCalibrationManifestSeal(r1.m272),
      [chk("M272 binds expected M264 calibration", r1.m272.upstreamAnchors.m264AnchorMatches === true)],
    ),
  ]);
}

// ---------------------------------------------------------------------------
// Auditor summary
// ---------------------------------------------------------------------------

export interface ConstraintIndependenceSummary {
  readonly principle: string;
  readonly externalConstraints: readonly {
    readonly constraintId: string;
    readonly status: string;
    readonly blocksSystemProgress: boolean;
  }[];
  readonly blockedObjectivesCount: number;
  readonly systemBlocked: boolean;
  readonly advanceableLocalFrontierCount: number;
  readonly localFrontierSubstrates: readonly string[];
}

export interface DualEnvelopeSummary {
  readonly scaledEnvelope: {
    readonly envelopeId: typeof SCALED_ENVELOPE_ID;
    readonly publishedBy: "M263";
    readonly meanRelativeVC: number;
  };
  readonly nativeEnvelope: {
    readonly envelopeId: typeof NATIVE_ENVELOPE_ID;
    readonly publishedBy: "M267";
    readonly meanRelativeVC: number;
  };
  readonly classes: readonly {
    readonly classId: string;
    readonly scaledEnvelopeRelativeVC: number;
    readonly nativeEnvelopeRelativeVC: number;
    readonly envelopeConversionFactor: number;
    readonly sameUnderlyingCpuLiveRun: boolean;
  }[];
  readonly meanEnvelopeConversionFactor: number;
  readonly allSameUnderlyingCpuLiveRun: boolean;
  readonly allPublishedValuesReplayedExactly: boolean;
  readonly crossEnvelopeComparisonAllowed: false;
  readonly note: string;
}

export interface VerifiedCpuLiveMetrics {
  readonly costUnitLabel: typeof COST_UNIT_LABEL;
  readonly unitsAreCustomerSavings: false;
  readonly classes: readonly {
    readonly classId: string;
    readonly baselineJ: number;
    readonly finalJ: number;
    readonly deltaJ: number;
    readonly vcGainRatio: number;
    readonly exactnessVerified: boolean;
    readonly stepDecision: string;
    readonly m253ArtifactDigestSha256: string;
  }[];
  readonly cumulativeVerifiedDeltaJ: number;
  readonly cumulativeVerifiedVcGainSum: number;
  readonly verifiedSteps: number;
  readonly allStepsAdvancedVerified: boolean;
  readonly m263MeanVcGainRatio: number;
  readonly m263AllClassesVerified: boolean;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
}

export interface HonestyBoundaries {
  readonly substrateStatus: "CPU_LIVE";
  readonly cpuIsSoleLiveCustomerExecutionSubstrate: true;
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly fourDScpStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly physicalBoardStatus: "needs real board";
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly fabricatedHardwareNumbers: false;
  readonly costUnitLabel: typeof COST_UNIT_LABEL;
}

export const M277_HONESTY_BOUNDARIES: HonestyBoundaries = Object.freeze({
  substrateStatus: "CPU_LIVE" as const,
  cpuIsSoleLiveCustomerExecutionSubstrate: true as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  virtualSiliconMode: "SIMULATION_ONLY" as const,
  evidenceOnly: true as const,
  canOverrideCpuGate: false as const,
  fourDScpStatus: "STUB_ONLY" as const,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  physicalBoardStatus: "needs real board" as const,
  acquisitionGate: "LOCKED (0 of 5)" as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  claimedAchievedSavings: false as const,
  fabricatedHardwareNumbers: false as const,
  costUnitLabel: COST_UNIT_LABEL,
});

export interface DeterminismSummary {
  readonly runs: 2;
  readonly anchoredManifestCount: number;
  readonly allAnchoredManifestsDoubleRunDeterministic: boolean;
  readonly sovereignAuditManifestDoubleRunDeterministic: boolean;
  /** Digest of the audit core (anchors + summaries) for pass 1 / pass 2; the final seal also covers probes. */
  readonly run1SovereignAuditManifestSha256: string;
  readonly run2SovereignAuditManifestSha256: string;
  readonly determinismScope: "AUDIT_CORE_EXCLUDING_DETERMINISM_AND_PROBES";
}

export interface AuditFaultProbeRecord {
  readonly probeId: string;
  readonly description: string;
  readonly expectedVerdict: AuditRejectionCode;
  readonly observedVerdict: AuditVerdictCode;
  readonly behavedAsExpected: boolean;
}

export interface SelfAdvancementAuditBundleBody {
  readonly schemaVersion: typeof M277_SCHEMA_VERSION;
  readonly contract: typeof M277_CONTRACT;
  readonly milestone: typeof M277_MILESTONE;
  readonly sequence: typeof M277_SEQUENCE;
  readonly firstVertical: "COMPUTE_SILICON";
  readonly auditMode: "READ_ONLY_INDEPENDENT_REPRODUCIBILITY_AUDIT";
  readonly route: typeof M277_AUDIT_ROUTE;
  readonly claim: "repeatable, independently verified net compute improvement";
  readonly claimQualification: "DETERMINISTIC_CPU_COST_MODEL_UNITS_NOT_CUSTOMER_SAVINGS";
  readonly anchors: readonly AnchorRecord[];
  readonly anchorSummary: {
    readonly requiredMilestones: readonly AnchorMilestone[];
    readonly anchoredCount: number;
    readonly allAnchored: boolean;
    readonly allSealsVerified: boolean;
    readonly allUpstreamConsistent: boolean;
  };
  readonly determinism: DeterminismSummary;
  readonly constraintIndependence: ConstraintIndependenceSummary;
  readonly dualEnvelope: DualEnvelopeSummary;
  readonly verifiedCpuLiveMetrics: VerifiedCpuLiveMetrics;
  readonly honestyBoundaries: HonestyBoundaries;
  readonly faultProbes: {
    readonly probes: readonly AuditFaultProbeRecord[];
    readonly cleanControlVerdict: AuditVerdictCode;
    readonly allBehavedAsExpected: boolean;
  };
  readonly canonicalAnchors: { readonly archiveRootDigest: string; readonly portableModelRefDigest: string };
  readonly honestyFooter: string;
}

export interface SelfAdvancementAuditBundle extends SelfAdvancementAuditBundleBody {
  readonly sovereignAuditManifestSha256: string;
}

// ---------------------------------------------------------------------------
// Independent verifier (fail-closed)
// ---------------------------------------------------------------------------

export type AuditRejectionCode =
  | "MISSING_UPSTREAM_ANCHOR_REJECTED"
  | "HONESTY_BOUNDARY_BREACH_REJECTED"
  | "NON_DETERMINISTIC_RUN_REJECTED"
  | "AUDIT_DIGEST_MISMATCH_REJECTED"
  | "MALFORMED_AUDIT_BUNDLE_REJECTED";

export type AuditVerdictCode = "AUDIT_VERIFIED" | AuditRejectionCode;

export interface AuditVerificationResult {
  readonly verdict: AuditVerdictCode;
  readonly verified: boolean;
  readonly findings: readonly string[];
  readonly recomputedSovereignAuditManifestSha256: string | null;
}

const HONESTY_EXPECTATIONS: Readonly<Record<keyof HonestyBoundaries, string | boolean>> = Object.freeze({
  substrateStatus: "CPU_LIVE",
  cpuIsSoleLiveCustomerExecutionSubstrate: true,
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconMode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
  fourDScpStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  physicalBoardStatus: "needs real board",
  acquisitionGate: "LOCKED (0 of 5)",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  fabricatedHardwareNumbers: false,
  costUnitLabel: COST_UNIT_LABEL,
});

function reject(verdict: AuditRejectionCode, findings: readonly string[], recomputed: string | null): AuditVerificationResult {
  return Object.freeze({ verdict, verified: false, findings: Object.freeze([...findings]), recomputedSovereignAuditManifestSha256: recomputed });
}

/**
 * Independently verify an audit bundle. Fail-closed, checked in a fixed order:
 * malformed -> missing upstream anchor -> honesty boundary breach -> non-determinism -> digest mismatch.
 */
export function verifyAuditBundle(input: unknown): AuditVerificationResult {
  let snapshot: unknown;
  try {
    snapshot = JSON.parse(JSON.stringify(input));
  } catch {
    return reject("MALFORMED_AUDIT_BUNDLE_REJECTED", ["bundle is not serializable JSON"], null);
  }
  if (!isRecord(snapshot)) return reject("MALFORMED_AUDIT_BUNDLE_REJECTED", ["bundle is not an object"], null);
  const b = snapshot;

  if (
    b.schemaVersion !== M277_SCHEMA_VERSION ||
    b.contract !== M277_CONTRACT ||
    b.milestone !== M277_MILESTONE ||
    typeof b.sovereignAuditManifestSha256 !== "string" ||
    !Array.isArray(b.anchors) ||
    !isRecord(b.determinism) ||
    !isRecord(b.honestyBoundaries)
  ) {
    return reject("MALFORMED_AUDIT_BUNDLE_REJECTED", ["bundle header, anchors, determinism or honesty block missing"], null);
  }

  // 1. Missing upstream anchor.
  const anchorFindings: string[] = [];
  const anchors = b.anchors.filter(isRecord);
  for (const m of REQUIRED_ANCHOR_MILESTONES) {
    const rec = anchors.find((a) => a.milestone === m);
    if (!rec) {
      anchorFindings.push("required upstream anchor " + m + " is missing");
      continue;
    }
    if (typeof rec.run1DigestSha256 !== "string" || !HEX64.test(rec.run1DigestSha256)) {
      anchorFindings.push("upstream anchor " + m + " has no valid run1 digest");
    }
    if (rec.sealVerified !== true) anchorFindings.push("upstream anchor " + m + " seal not verified");
    if (rec.upstreamConsistent !== true) anchorFindings.push("upstream anchor " + m + " cross-module anchors inconsistent");
  }
  if (anchorFindings.length > 0) return reject("MISSING_UPSTREAM_ANCHOR_REJECTED", anchorFindings, null);

  // 2. Honesty boundary breach.
  const honestyFindings: string[] = [];
  const hb = b.honestyBoundaries;
  for (const key of Object.keys(HONESTY_EXPECTATIONS) as (keyof HonestyBoundaries)[]) {
    if (hb[key] !== HONESTY_EXPECTATIONS[key]) {
      honestyFindings.push("honestyBoundaries." + key + " = " + JSON.stringify(hb[key]) + " breaches required " + JSON.stringify(HONESTY_EXPECTATIONS[key]));
    }
  }
  if (isRecord(b.verifiedCpuLiveMetrics)) {
    if (b.verifiedCpuLiveMetrics.unitsAreCustomerSavings !== false) honestyFindings.push("verifiedCpuLiveMetrics claims cost-model units are customer savings");
    if (b.verifiedCpuLiveMetrics.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") honestyFindings.push("verifiedCpuLiveMetrics customer savings status breached");
  }
  if (isRecord(b.constraintIndependence) && b.constraintIndependence.systemBlocked !== false) {
    honestyFindings.push("constraintIndependence.systemBlocked must be false (Blocked objective != Blocked system)");
  }
  if (b.honestyFooter !== M277_HONESTY_FOOTER) honestyFindings.push("honesty footer altered");
  if (honestyFindings.length > 0) return reject("HONESTY_BOUNDARY_BREACH_REJECTED", honestyFindings, null);

  // 3. Non-determinism.
  const detFindings: string[] = [];
  for (const rec of anchors) {
    if (rec.run1DigestSha256 !== rec.run2DigestSha256 || rec.doubleRunDeterministic !== true) {
      detFindings.push("anchor " + String(rec.milestone) + " differs between run 1 and run 2");
    }
  }
  const det = b.determinism;
  if (
    det.run1SovereignAuditManifestSha256 !== det.run2SovereignAuditManifestSha256 ||
    det.sovereignAuditManifestDoubleRunDeterministic !== true ||
    det.allAnchoredManifestsDoubleRunDeterministic !== true
  ) {
    detFindings.push("sovereign audit manifest not double-run deterministic");
  }
  if (detFindings.length > 0) return reject("NON_DETERMINISTIC_RUN_REJECTED", detFindings, null);

  // 4. Digest seal.
  const rest: Record<string, unknown> = { ...b };
  delete rest.sovereignAuditManifestSha256;
  const recomputed = hashOf(rest);
  if (recomputed !== b.sovereignAuditManifestSha256) {
    return reject("AUDIT_DIGEST_MISMATCH_REJECTED", ["sovereignAuditManifestSha256 does not match recomputed seal"], recomputed);
  }
  return Object.freeze({
    verdict: "AUDIT_VERIFIED" as const,
    verified: true,
    findings: Object.freeze([] as string[]),
    recomputedSovereignAuditManifestSha256: recomputed,
  });
}

// ---------------------------------------------------------------------------
// Bundle construction
// ---------------------------------------------------------------------------

type UnsealedCore = Omit<SelfAdvancementAuditBundleBody, "determinism" | "faultProbes">;

function buildCore(r1: StackRun, r2: StackRun): UnsealedCore {
  const anchors = anchorsFor(r1, r2);
  const m268 = r1.m268;
  const m269 = r1.m269;

  return {
    schemaVersion: M277_SCHEMA_VERSION,
    contract: M277_CONTRACT,
    milestone: M277_MILESTONE,
    sequence: M277_SEQUENCE,
    firstVertical: "COMPUTE_SILICON",
    auditMode: "READ_ONLY_INDEPENDENT_REPRODUCIBILITY_AUDIT",
    route: M277_AUDIT_ROUTE,
    claim: "repeatable, independently verified net compute improvement",
    claimQualification: "DETERMINISTIC_CPU_COST_MODEL_UNITS_NOT_CUSTOMER_SAVINGS",
    anchors,
    anchorSummary: Object.freeze({
      requiredMilestones: REQUIRED_ANCHOR_MILESTONES,
      anchoredCount: anchors.filter((a) => a.anchored).length,
      allAnchored: anchors.length === REQUIRED_ANCHOR_MILESTONES.length && anchors.every((a) => a.anchored),
      allSealsVerified: anchors.every((a) => a.sealVerified),
      allUpstreamConsistent: anchors.every((a) => a.upstreamConsistent),
    }),
    constraintIndependence: Object.freeze({
      principle: m268.constraintIndependencePrinciple,
      externalConstraints: Object.freeze(
        m268.externalConstraints.map((c) =>
          Object.freeze({
            constraintId: String(c.constraintId),
            status: String(c.status),
            blocksSystemProgress: Boolean(c.blocksSystemProgress),
          }),
        ),
      ),
      blockedObjectivesCount: m268.constraintSummary.blockedObjectivesCount,
      systemBlocked: m268.constraintSummary.systemBlocked,
      advanceableLocalFrontierCount: m268.constraintSummary.advanceableLocalFrontierCount,
      localFrontierSubstrates: Object.freeze(
        Array.from(new Set(m268.localAdvanceableFrontier.map((f) => String(f.substrate)))).sort(),
      ),
    }),
    dualEnvelope: Object.freeze({
      scaledEnvelope: Object.freeze({
        envelopeId: SCALED_ENVELOPE_ID,
        publishedBy: "M263" as const,
        meanRelativeVC: m269.aggregate.meanScaledEnvelopeRelativeVC,
      }),
      nativeEnvelope: Object.freeze({
        envelopeId: NATIVE_ENVELOPE_ID,
        publishedBy: "M267" as const,
        meanRelativeVC: m269.aggregate.meanNativeEnvelopeRelativeVC,
      }),
      classes: Object.freeze(
        m269.classes.map((c) =>
          Object.freeze({
            classId: String(c.classId),
            scaledEnvelopeRelativeVC: c.scaledEnvelope.publishedRelativeVC,
            nativeEnvelopeRelativeVC: c.nativeEnvelope.publishedRelativeVC,
            envelopeConversionFactor: c.envelopeConversionFactor,
            sameUnderlyingCpuLiveRun: c.sameUnderlyingCpuLiveRun,
          }),
        ),
      ),
      meanEnvelopeConversionFactor: m269.aggregate.meanEnvelopeConversionFactor,
      allSameUnderlyingCpuLiveRun: m269.aggregate.allSameUnderlyingCpuLiveRun,
      allPublishedValuesReplayedExactly: m269.aggregate.allPublishedValuesReplayedExactly,
      crossEnvelopeComparisonAllowed: false as const,
      note: "Relative VC values from the M263 scaled envelope and the M267 native envelope are reported side by side with their envelope ids; they measure the same CPU_LIVE runs on different unit scales and must never be compared across envelopes.",
    }),
    verifiedCpuLiveMetrics: Object.freeze({
      costUnitLabel: COST_UNIT_LABEL,
      unitsAreCustomerSavings: false as const,
      classes: Object.freeze(
        m268.steps.map((s) =>
          Object.freeze({
            classId: String(s.classId),
            baselineJ: s.baselineJ,
            finalJ: s.finalJ,
            deltaJ: s.deltaJ,
            vcGainRatio: s.vcGainRatio,
            exactnessVerified: s.exactnessVerified,
            stepDecision: String(s.stepDecision),
            m253ArtifactDigestSha256: s.m253ArtifactDigestSha256,
          }),
        ),
      ),
      cumulativeVerifiedDeltaJ: m268.summary.cumulativeVerifiedDeltaJ,
      cumulativeVerifiedVcGainSum: m268.summary.cumulativeVerifiedVcGainSum,
      verifiedSteps: m268.summary.verifiedSteps,
      allStepsAdvancedVerified: m268.summary.allStepsAdvancedVerified,
      m263MeanVcGainRatio: r1.m263.aggregate.meanVcGainRatio,
      m263AllClassesVerified: r1.m263.allClassesVerified,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    }),
    honestyBoundaries: M277_HONESTY_BOUNDARIES,
    canonicalAnchors: Object.freeze({
      archiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
      portableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
    }),
    honestyFooter: M277_HONESTY_FOOTER,
  };
}

function seal(body: SelfAdvancementAuditBundleBody): SelfAdvancementAuditBundle {
  return Object.freeze({ ...body, sovereignAuditManifestSha256: hashOf(body) });
}

function flipHex(d: string): string {
  return (d[0] === "0" ? "1" : "0") + d.slice(1);
}

/** Build probe variants of a sealed bundle; exported so checks can replay them independently. */
export function buildAuditFaultProbeInputs(bundle: SelfAdvancementAuditBundle): readonly {
  readonly probeId: string;
  readonly description: string;
  readonly expectedVerdict: AuditRejectionCode;
  readonly input: unknown;
}[] {
  const base = JSON.parse(JSON.stringify(bundle)) as Record<string, unknown>;
  const reseal = (o: Record<string, unknown>): Record<string, unknown> => {
    const rest = { ...o };
    delete rest.sovereignAuditManifestSha256;
    return { ...rest, sovereignAuditManifestSha256: hashOf(rest) };
  };

  const tampered = { ...base, sovereignAuditManifestSha256: flipHex(String(base.sovereignAuditManifestSha256)) };
  const tamperedContent = { ...base, claimQualification: "ALTERED" };

  const det = { ...(base.determinism as Record<string, unknown>) };
  det.run2SovereignAuditManifestSha256 = flipHex(String(det.run1SovereignAuditManifestSha256));
  det.sovereignAuditManifestDoubleRunDeterministic = false;
  const nondet = reseal({ ...base, determinism: det });

  const anchorsArr = (base.anchors as Record<string, unknown>[]).map((a) => ({ ...a }));
  anchorsArr[0] = { ...anchorsArr[0], run2DigestSha256: flipHex(String(anchorsArr[0].run1DigestSha256)), doubleRunDeterministic: false };
  const nondetAnchor = reseal({ ...base, anchors: anchorsArr });

  const honestyOverride = reseal({
    ...base,
    honestyBoundaries: { ...(base.honestyBoundaries as Record<string, unknown>), canOverrideCpuGate: true },
  });
  const honestySavings = reseal({
    ...base,
    honestyBoundaries: {
      ...(base.honestyBoundaries as Record<string, unknown>),
      customerSavingsStatus: "MEASURED",
      claimedAchievedSavings: true,
    },
  });

  const missing = reseal({
    ...base,
    anchors: (base.anchors as Record<string, unknown>[]).filter((a) => a.milestone !== "M267"),
  });
  const blankAnchor = reseal({
    ...base,
    anchors: (base.anchors as Record<string, unknown>[]).map((a) => (a.milestone === "M256" ? { ...a, run1DigestSha256: "" } : a)),
  });

  return Object.freeze([
    { probeId: "P1_TAMPERED_DIGEST", description: "sovereignAuditManifestSha256 altered", expectedVerdict: "AUDIT_DIGEST_MISMATCH_REJECTED" as const, input: tampered },
    { probeId: "P1B_TAMPERED_CONTENT", description: "bundle content altered without resealing", expectedVerdict: "AUDIT_DIGEST_MISMATCH_REJECTED" as const, input: tamperedContent },
    { probeId: "P2_DOUBLE_RUN_NON_DETERMINISM", description: "resealed bundle whose sovereign run2 digest differs from run1", expectedVerdict: "NON_DETERMINISTIC_RUN_REJECTED" as const, input: nondet },
    { probeId: "P2B_ANCHOR_NON_DETERMINISM", description: "resealed bundle whose M253 anchor differs between runs", expectedVerdict: "NON_DETERMINISTIC_RUN_REJECTED" as const, input: nondetAnchor },
    { probeId: "P3_CPU_GATE_OVERRIDE", description: "resealed bundle claiming canOverrideCpuGate: true", expectedVerdict: "HONESTY_BOUNDARY_BREACH_REJECTED" as const, input: honestyOverride },
    { probeId: "P3B_MEASURED_SAVINGS_CLAIM", description: "resealed bundle claiming measured customer savings", expectedVerdict: "HONESTY_BOUNDARY_BREACH_REJECTED" as const, input: honestySavings },
    { probeId: "P4_MISSING_UPSTREAM_ANCHOR", description: "resealed bundle with the M267 anchor removed", expectedVerdict: "MISSING_UPSTREAM_ANCHOR_REJECTED" as const, input: missing },
    { probeId: "P4B_BLANK_UPSTREAM_ANCHOR", description: "resealed bundle with the M256 anchor digest blanked", expectedVerdict: "MISSING_UPSTREAM_ANCHOR_REJECTED" as const, input: blankAnchor },
  ]);
}

function coreDigest(core: UnsealedCore): string {
  return hashOf(core);
}

function assembleBody(core1: UnsealedCore, core2: UnsealedCore): SelfAdvancementAuditBundle {
  const d1 = coreDigest(core1);
  const d2 = coreDigest(core2);
  const determinism: DeterminismSummary = Object.freeze({
    runs: 2 as const,
    anchoredManifestCount: core1.anchors.length,
    allAnchoredManifestsDoubleRunDeterministic: core1.anchors.every((a) => a.doubleRunDeterministic),
    sovereignAuditManifestDoubleRunDeterministic: d1 === d2,
    run1SovereignAuditManifestSha256: d1,
    run2SovereignAuditManifestSha256: d2,
    determinismScope: "AUDIT_CORE_EXCLUDING_DETERMINISM_AND_PROBES" as const,
  });

  // Probe records are computed on a provisional sealed bundle; verdicts do not depend on the digest value.
  const provisionalProbes = {
    probes: [] as readonly AuditFaultProbeRecord[],
    cleanControlVerdict: "AUDIT_VERIFIED" as AuditVerdictCode,
    allBehavedAsExpected: true,
  };
  const provisional = seal({ ...core1, determinism, faultProbes: provisionalProbes });
  const cleanControlVerdict = verifyAuditBundle(provisional).verdict;
  const probes: AuditFaultProbeRecord[] = buildAuditFaultProbeInputs(provisional).map((p) => {
    const observedVerdict = verifyAuditBundle(p.input).verdict;
    return Object.freeze({
      probeId: p.probeId,
      description: p.description,
      expectedVerdict: p.expectedVerdict,
      observedVerdict,
      behavedAsExpected: observedVerdict === p.expectedVerdict,
    });
  });
  return seal({
    ...core1,
    determinism,
    faultProbes: Object.freeze({
      probes: Object.freeze(probes),
      cleanControlVerdict,
      allBehavedAsExpected: cleanControlVerdict === "AUDIT_VERIFIED" && probes.every((p) => p.behavedAsExpected),
    }),
  });
}

/**
 * Build the Independent Reproducibility Audit Bundle. Runs the full origin/main stack twice and seals the result
 * under sovereignAuditManifestSha256. Read-only: no writes, no network, no mutation of upstream objects.
 */
export function buildSelfAdvancementAuditBundle(): SelfAdvancementAuditBundle {
  const run1 = runStack();
  const run2 = runStack();
  const core1 = buildCore(run1, run2);
  // Second independent audit pass: fresh re-execution of every anchored module.
  const core2 = buildCore(runStack(), runStack());
  return assembleBody(core1, core2);
}

export function verifySelfAdvancementAuditBundleSeal(bundle: SelfAdvancementAuditBundle): boolean {
  const rest: Record<string, unknown> = { ...bundle };
  delete rest.sovereignAuditManifestSha256;
  return hashOf(rest) === bundle.sovereignAuditManifestSha256;
}

