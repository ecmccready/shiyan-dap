/**
 * M283 - Telemetry & Governance Horizontal Evidence Hook
 * (aethel.compute-loop.telemetry-governance-hook/1). PR 16 of 20 in the
 * M268-M287 sequential rollout for the Compute/Silicon first vertical.
 *
 * Stage 2 of the commercial sequencing (Telemetry/Governance) is horizontal
 * from day one: it attaches auditable execution telemetry, drift/tamper
 * governance and policy compliance to every verified Compute/Silicon run
 * without mixing verticals. This module:
 *
 *   1. Registers a deterministic horizontal governance policy registry
 *      (GOVERNANCE_POLICY_RULES, 8 rules) anchored to live origin/main
 *      modules M253 (harness), M256 (ledger), M261 (observability),
 *      M268 (recursive self-advancement) and M275 (adversarial harness).
 *   2. Emits a sealed horizontal governance snapshot
 *      (buildTelemetryGovernanceSnapshot) with one governance record per
 *      Compute/Silicon workload class plus an aggregate verdict.
 *   3. Evaluates incoming telemetry/governance events fail closed
 *      (evaluateGovernanceEvent): EVENT_ACCEPTED_COMPLIANT on valid events,
 *      exact rejection codes on policy breaches.
 *   4. Seals everything into telemetryGovernanceManifestSha256.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate. Virtual
 * Silicon is SIMULATION_ONLY evidence and can never override the CPU gate.
 * Customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN. The physical board
 * remains "needs real board". Adjacent verticals stay in their own areas and
 * are never deleted.
 *
 * Pure computation: no writes, no persistence, no network.
 */
import { hashOf } from "../aethel-v1/sha256";
import {
  M253_HONESTY_FOOTER,
  WORKLOAD_CLASSES,
  runProductionExecutionHarness,
  type WorkloadClass,
} from "../production-execution/recursive-cost-harness";
import {
  buildVerifiedCostLedger,
  verifyCostLedgerChain,
} from "../production-execution/verified-cost-ledger";
import {
  buildProductionObservabilitySnapshot,
  verifyClassTelemetryRecord,
  verifyObservabilitySnapshot,
} from "../production-execution/observability-telemetry";
import {
  runRecursiveSelfAdvancementEvaluation,
  verifySelfAdvancementManifestSeal,
} from "../self-advancement/recursive-self-advancement";
import {
  runAdversarialDriftTamperHarness,
  verifyAdversarialHarnessManifestSeal,
} from "../self-advancement/adversarial-drift-tamper-harness";

export const M283_CONTRACT = "aethel.compute-loop.telemetry-governance-hook/1" as const;
export const M283_MILESTONE = "M283" as const;
export const M283_SCHEMA_VERSION = "m283-telemetry-governance-manifest-v1" as const;
export const M283_EVENT_SCHEMA = "m283-telemetry-governance-event-v1" as const;
export const M283_SEQUENCE = "M268-M287 Recursive Self-Advancement Rollout" as const;
export const M283_PASS = "Pass 2: Commercial Compute/Silicon End-to-End UI/UX Loop" as const;
export const M283_PRIMARY_VERTICAL = "compute-silicon" as const;
export const M283_HORIZONTAL_STAGE = "STAGE_2_HORIZONTAL_GOVERNANCE" as const;
export const M283_HONESTY_FOOTER = M253_HONESTY_FOOTER;
export const M283_COST_UNIT_LABEL = "DETERMINISTIC_CPU_COST_MODEL_UNITS" as const;

const HEX64 = /^[0-9a-f]{64}$/;

// ---------------------------------------------------------------------------
// Horizontal governance policy registry
// ---------------------------------------------------------------------------

export type GovernancePolicyId =
  | "GOV_CPU_LIVE_EXACTNESS_REQUIRED"
  | "GOV_LEDGER_CHAIN_CONTINUITY"
  | "GOV_OBSERVABILITY_SLO_AND_DRIFT_BOUND"
  | "GOV_EXTERNAL_CONSTRAINT_NON_BLOCKING"
  | "GOV_ADVERSARIAL_RESILIENCE_100_PCT"
  | "GOV_VIRTUAL_SILICON_EVIDENCE_ONLY"
  | "GOV_VERTICAL_SEPARATION_ENFORCED"
  | "GOV_HONEST_COMMERCIAL_CLAIMS";

export interface GovernancePolicyRule {
  readonly policyId: GovernancePolicyId;
  readonly anchorMilestone: "M253" | "M256" | "M261" | "M268" | "M275" | "M253/M256/M261/M268/M275";
  readonly requirement: string;
}

export const GOVERNANCE_POLICY_RULES: readonly GovernancePolicyRule[] = Object.freeze([
  Object.freeze({
    policyId: "GOV_CPU_LIVE_EXACTNESS_REQUIRED" as const,
    anchorMilestone: "M253" as const,
    requirement:
      "Every Compute/Silicon class run on CPU_LIVE must be exactness verified against the independent reference digest and monotone (finalJ <= baselineJ).",
  }),
  Object.freeze({
    policyId: "GOV_LEDGER_CHAIN_CONTINUITY" as const,
    anchorMilestone: "M256" as const,
    requirement:
      "The verified cost ledger hash chain must be continuous from genesis to chain tip and pass the fail-closed chain verifier.",
  }),
  Object.freeze({
    policyId: "GOV_OBSERVABILITY_SLO_AND_DRIFT_BOUND" as const,
    anchorMilestone: "M261" as const,
    requirement:
      "Production observability health must be NOMINAL with zero monotone-gate rejections, zero exactness failures and sealed per-class telemetry records.",
  }),
  Object.freeze({
    policyId: "GOV_EXTERNAL_CONSTRAINT_NON_BLOCKING" as const,
    anchorMilestone: "M268" as const,
    requirement:
      "Unavailable external constraints gate only their own objectives (Blocked objective != Blocked system); systemBlocked must be false.",
  }),
  Object.freeze({
    policyId: "GOV_ADVERSARIAL_RESILIENCE_100_PCT" as const,
    anchorMilestone: "M275" as const,
    requirement: "Adversarial drift/tamper harness must report detectionRate === 1.0 and falsePositiveRate === 0.0.",
  }),
  Object.freeze({
    policyId: "GOV_VIRTUAL_SILICON_EVIDENCE_ONLY" as const,
    anchorMilestone: "M253/M256/M261/M268/M275" as const,
    requirement:
      "Virtual Silicon is SIMULATION_ONLY added evidence (evidenceOnly: true, canOverrideCpuGate: false) and never overrides the CPU gate.",
  }),
  Object.freeze({
    policyId: "GOV_VERTICAL_SEPARATION_ENFORCED" as const,
    anchorMilestone: "M253/M256/M261/M268/M275" as const,
    requirement:
      "Compute/Silicon owns the front door; Telemetry/Governance attaches horizontally; adjacent verticals stay separate and are never deleted.",
  }),
  Object.freeze({
    policyId: "GOV_HONEST_COMMERCIAL_CLAIMS" as const,
    anchorMilestone: "M253/M256/M261/M268/M275" as const,
    requirement:
      'Customer savings stay UNMEASURED_UNTIL_CUSTOMER_RUN, the physical board stays "needs real board", acquisition gate stays LOCKED (0 of 5).',
  }),
]);

export type GovernanceVerdict = "PASS" | "FAIL";

export interface GovernancePolicyEvaluation {
  readonly policyId: GovernancePolicyId;
  readonly anchorMilestone: GovernancePolicyRule["anchorMilestone"];
  readonly requirement: string;
  readonly observed: Readonly<Record<string, string | number | boolean | null>>;
  readonly verdict: GovernanceVerdict;
  readonly evaluationSha256: string;
}

// ---------------------------------------------------------------------------
// Upstream context (live origin/main modules, loaded once per snapshot)
// ---------------------------------------------------------------------------

export interface TelemetryGovernanceUpstreamAnchors {
  readonly m253HarnessManifestSha256: string;
  readonly m253HarnessSealRecomputed: boolean;
  readonly m256LedgerManifestSha256: string;
  readonly m256LedgerChainValid: boolean;
  readonly m256LedgerChainFailureReason: string | null;
  readonly m261ObservabilityManifestSha256: string;
  readonly m261SnapshotSealVerified: boolean;
  readonly m268AdvancementManifestSha256: string;
  readonly m268ManifestSealVerified: boolean;
  readonly m275AdversarialHarnessManifestSha256: string;
  readonly m275ManifestSealVerified: boolean;
  readonly upstreamAnchorsConsistent: boolean;
}

export interface ClassUpstreamFacts {
  readonly classId: WorkloadClass;
  readonly m253ArtifactDigestSha256: string;
  readonly m253ExactnessVerified: boolean;
  readonly m253MonotoneInvariantHeld: boolean;
  readonly baselineJ: number;
  readonly finalJ: number;
  readonly deltaJ: number;
  readonly m256LedgerEntrySha256: string;
  readonly m256LedgerEntryExact: boolean;
  readonly m261TelemetryRecordSha256: string;
  readonly m261TelemetryRecordSealVerified: boolean;
  readonly m261ExactnessVerified: boolean;
  readonly m261MonotoneGatePassed: boolean;
  readonly m261RelativeReductionPct: number;
}

export interface TelemetryGovernanceUpstreamContext {
  readonly anchors: TelemetryGovernanceUpstreamAnchors;
  readonly classFacts: readonly ClassUpstreamFacts[];
  readonly ledger: {
    readonly genesisSha256: string;
    readonly chainTipSha256: string;
    readonly entryCount: number;
    readonly chainLinksContinuous: boolean;
    readonly allEntriesExact: boolean;
    readonly allEntriesMonotone: boolean;
  };
  readonly observability: {
    readonly overallHealthStatus: string;
    readonly alertCode: string | null;
    readonly monotoneGateRejections: number;
    readonly exactnessFailures: number;
    readonly classesObserved: number;
    readonly allRecordSealsVerified: boolean;
  };
  readonly selfAdvancement: {
    readonly blockedObjectivesCount: number;
    readonly systemBlocked: boolean;
    readonly allExternalConstraintsNonBlocking: boolean;
    readonly advanceableLocalFrontierCount: number;
    readonly allStepsAdvancedVerified: boolean;
  };
  readonly adversarial: {
    readonly detectionRate: number;
    readonly falsePositiveRate: number;
    readonly attackVectorCount: number;
    readonly detectedCount: number;
    readonly cleanControlCount: number;
    readonly upstreamUnchanged: boolean;
  };
  readonly virtualSiliconRefs: readonly {
    readonly source: string;
    readonly mode: string;
    readonly evidenceOnly: boolean;
    readonly canOverrideCpuGate: boolean;
  }[];
  readonly firstVerticals: readonly { readonly milestone: string; readonly firstVertical: string }[];
  readonly commercial: {
    readonly customerSavingsStatuses: readonly string[];
    readonly claimedAchievedSavingsFlags: readonly boolean[];
    readonly acquisitionGates: readonly string[];
    readonly physicalBoardStatus: string;
  };
}

function recomputeM253HarnessSealLocal(h: ReturnType<typeof runProductionExecutionHarness>): string {
  return hashOf({
    contract: h.contract,
    milestone: h.milestone,
    planes: h.planes,
    artifactDigests: h.artifacts.map((a) => a.artifactDigestSha256),
    stateSignatures: h.artifacts.map((a) => a.stateSignatureSha256),
    honestyFooter: h.honestyFooter,
  });
}

export function loadTelemetryGovernanceUpstreamContext(): TelemetryGovernanceUpstreamContext {
  const harness = runProductionExecutionHarness();
  const ledger = buildVerifiedCostLedger();
  const ledgerVerification = verifyCostLedgerChain(ledger);
  const observability = buildProductionObservabilitySnapshot();
  const advancement = runRecursiveSelfAdvancementEvaluation();
  const adversarial = runAdversarialDriftTamperHarness().manifest;

  let chainLinksContinuous = ledger.entries.length > 0 && ledger.entries[0].prevEntrySha256 === ledger.genesisSha256;
  for (let i = 1; i < ledger.entries.length; i++) {
    if (ledger.entries[i].prevEntrySha256 !== ledger.entries[i - 1].entrySha256) chainLinksContinuous = false;
  }
  if (
    ledger.entries.length > 0 &&
    ledger.chainTipSha256 !== ledger.entries[ledger.entries.length - 1].entrySha256
  ) {
    chainLinksContinuous = false;
  }
  if (ledger.entryCount !== ledger.entries.length) chainLinksContinuous = false;

  const anchorsConsistent =
    ledger.upstreamBindings.m253HarnessManifestSha256 === harness.harnessManifestSha256 &&
    observability.upstream.m253HarnessManifestSha256 === harness.harnessManifestSha256 &&
    advancement.upstream.m253HarnessManifestSha256 === harness.harnessManifestSha256 &&
    harness.artifacts.every((a) =>
      ledger.entries.some(
        (e) => e.workloadClass === a.workloadClass && e.m253ArtifactDigestSha256 === a.artifactDigestSha256,
      ),
    ) &&
    observability.records.every((r) =>
      harness.artifacts.some(
        (a) => a.workloadClass === r.classId && a.artifactDigestSha256 === r.m253ArtifactDigestSha256,
      ),
    );

  const allRecordSealsVerified =
    observability.records.length === WORKLOAD_CLASSES.length &&
    observability.records.every((r) => verifyClassTelemetryRecord(r));

  const anchors: TelemetryGovernanceUpstreamAnchors = Object.freeze({
    m253HarnessManifestSha256: harness.harnessManifestSha256,
    m253HarnessSealRecomputed: recomputeM253HarnessSealLocal(harness) === harness.harnessManifestSha256,
    m256LedgerManifestSha256: ledger.ledgerManifestSha256,
    m256LedgerChainValid: ledgerVerification.valid === true,
    m256LedgerChainFailureReason: ledgerVerification.failureReason,
    m261ObservabilityManifestSha256: observability.observabilityManifestSha256,
    m261SnapshotSealVerified: verifyObservabilitySnapshot(observability),
    m268AdvancementManifestSha256: advancement.advancementManifestSha256,
    m268ManifestSealVerified: verifySelfAdvancementManifestSeal(advancement),
    m275AdversarialHarnessManifestSha256: adversarial.adversarialHarnessManifestSha256,
    m275ManifestSealVerified: verifyAdversarialHarnessManifestSeal(adversarial),
    upstreamAnchorsConsistent: anchorsConsistent,
  });

  const classFacts: ClassUpstreamFacts[] = WORKLOAD_CLASSES.map((classId) => {
    const artifact = harness.artifacts.find((a) => a.workloadClass === classId);
    const entry = ledger.entries.find((e) => e.workloadClass === classId);
    const record = observability.records.find((r) => r.classId === classId);
    if (!artifact || !entry || !record) {
      throw new Error("Missing upstream record for workload class " + classId);
    }
    return Object.freeze({
      classId,
      m253ArtifactDigestSha256: artifact.artifactDigestSha256,
      m253ExactnessVerified: artifact.exactnessVerified,
      m253MonotoneInvariantHeld: artifact.monotoneInvariantHeld,
      baselineJ: artifact.baselineJ,
      finalJ: artifact.finalJ,
      deltaJ: artifact.baselineJ - artifact.finalJ,
      m256LedgerEntrySha256: entry.entrySha256,
      m256LedgerEntryExact: entry.exactnessVerified && entry.monotoneInvariantHeld,
      m261TelemetryRecordSha256: record.telemetryRecordSha256,
      m261TelemetryRecordSealVerified: verifyClassTelemetryRecord(record),
      m261ExactnessVerified: record.exactnessVerified,
      m261MonotoneGatePassed: record.monotoneGatePassed,
      m261RelativeReductionPct: record.relativeReductionPct,
    });
  });

  return Object.freeze({
    anchors,
    classFacts: Object.freeze(classFacts),
    ledger: Object.freeze({
      genesisSha256: ledger.genesisSha256,
      chainTipSha256: ledger.chainTipSha256,
      entryCount: ledger.entryCount,
      chainLinksContinuous,
      allEntriesExact: ledger.allEntriesExact,
      allEntriesMonotone: ledger.allEntriesMonotone,
    }),
    observability: Object.freeze({
      overallHealthStatus: observability.health.overallHealthStatus,
      alertCode: observability.health.alertCode,
      monotoneGateRejections: observability.health.monotoneGateRejections,
      exactnessFailures: observability.health.exactnessFailures,
      classesObserved: observability.health.classesObserved,
      allRecordSealsVerified,
    }),
    selfAdvancement: Object.freeze({
      blockedObjectivesCount: advancement.constraintSummary.blockedObjectivesCount,
      systemBlocked: advancement.constraintSummary.systemBlocked,
      allExternalConstraintsNonBlocking: advancement.externalConstraints.every((c) => c.blocksSystemProgress === false),
      advanceableLocalFrontierCount: advancement.constraintSummary.advanceableLocalFrontierCount,
      allStepsAdvancedVerified: advancement.summary.allStepsAdvancedVerified,
    }),
    adversarial: Object.freeze({
      detectionRate: adversarial.detectionRate,
      falsePositiveRate: adversarial.falsePositiveRate,
      attackVectorCount: adversarial.attackVectorCount,
      detectedCount: adversarial.detectedCount,
      cleanControlCount: adversarial.cleanControlCount,
      upstreamUnchanged: adversarial.immutability.upstreamUnchanged,
    }),
    virtualSiliconRefs: Object.freeze([
      Object.freeze({
        source: "M256_VERIFIED_COST_LEDGER",
        mode: ledger.virtualSiliconEvidence.mode,
        evidenceOnly: ledger.virtualSiliconEvidence.evidenceOnly,
        canOverrideCpuGate: ledger.virtualSiliconEvidence.canOverrideCpuGate,
      }),
      Object.freeze({
        source: "M261_OBSERVABILITY_TELEMETRY",
        mode: observability.virtualSiliconEvidence.mode,
        evidenceOnly: observability.virtualSiliconEvidence.evidenceOnly,
        canOverrideCpuGate: observability.virtualSiliconEvidence.canOverrideCpuGate,
      }),
      Object.freeze({
        source: "M268_RECURSIVE_SELF_ADVANCEMENT",
        mode: advancement.virtualSiliconEvidence.mode,
        evidenceOnly: advancement.virtualSiliconEvidence.evidenceOnly,
        canOverrideCpuGate: advancement.virtualSiliconEvidence.canOverrideCpuGate,
      }),
      Object.freeze({
        source: "M275_ADVERSARIAL_DRIFT_TAMPER_HARNESS",
        mode: adversarial.honestyPosture.virtualSiliconMode,
        evidenceOnly: adversarial.honestyPosture.evidenceOnly,
        canOverrideCpuGate: adversarial.honestyPosture.canOverrideCpuGate,
      }),
    ]),
    firstVerticals: Object.freeze([
      Object.freeze({ milestone: "M253", firstVertical: harness.firstVertical }),
      Object.freeze({ milestone: "M256", firstVertical: ledger.firstVertical }),
      Object.freeze({ milestone: "M261", firstVertical: observability.firstVertical }),
      Object.freeze({ milestone: "M268", firstVertical: advancement.firstVertical }),
      Object.freeze({ milestone: "M275", firstVertical: adversarial.firstVertical }),
    ]),
    commercial: Object.freeze({
      customerSavingsStatuses: Object.freeze([
        harness.commercialPosture.customerSavingsStatus,
        ledger.acceptancePosture.customerSavingsStatus,
        observability.commercialPosture.customerSavingsStatus,
        advancement.commercialPosture.customerSavingsStatus,
        adversarial.honestyPosture.customerSavingsStatus,
      ]),
      claimedAchievedSavingsFlags: Object.freeze([
        harness.commercialPosture.claimedAchievedSavings,
        ledger.acceptancePosture.claimedAchievedSavings,
        observability.commercialPosture.claimedAchievedSavings,
        advancement.commercialPosture.claimedAchievedSavings,
        adversarial.honestyPosture.claimedAchievedSavings,
      ]),
      acquisitionGates: Object.freeze([
        harness.commercialPosture.acquisitionGate,
        ledger.acceptancePosture.acquisitionGate,
        observability.commercialPosture.acquisitionGate,
        advancement.commercialPosture.acquisitionGate,
        adversarial.honestyPosture.acquisitionGate,
      ]),
      physicalBoardStatus: adversarial.honestyPosture.physicalBoardStatus,
    }),
  });
}

// ---------------------------------------------------------------------------
// Horizontal separation metadata
// ---------------------------------------------------------------------------

export interface AdjacentVerticalRecord {
  readonly verticalId: string;
  readonly commercialStage: string;
  readonly relationship: string;
  readonly keptSeparate: true;
  readonly deleted: false;
  readonly routedThroughComputeSiliconFrontDoor: false;
}

export interface HorizontalSeparationMetadata {
  readonly stage: typeof M283_HORIZONTAL_STAGE;
  readonly primaryVertical: typeof M283_PRIMARY_VERTICAL;
  readonly frontPageOwner: typeof M283_PRIMARY_VERTICAL;
  readonly attachmentMode: "HORIZONTAL_EVIDENCE_HOOK_READ_ONLY";
  readonly adjacentVerticals: readonly AdjacentVerticalRecord[];
  readonly allAdjacentVerticalsSeparatedAndRetained: boolean;
}

export const ADJACENT_VERTICALS: readonly AdjacentVerticalRecord[] = Object.freeze([
  Object.freeze({
    verticalId: "telemetry-governance",
    commercialStage: "STAGE_2_HORIZONTAL_GOVERNANCE",
    relationship: "Horizontal from day one: attaches auditable telemetry and governance evidence to verified runs.",
    keptSeparate: true as const,
    deleted: false as const,
    routedThroughComputeSiliconFrontDoor: false as const,
  }),
  Object.freeze({
    verticalId: "physical-ai-robotics",
    commercialStage: "STAGE_3_ADJACENT_REUSE",
    relationship: "Adjacent reuse path kept in its own vertical area.",
    keptSeparate: true as const,
    deleted: false as const,
    routedThroughComputeSiliconFrontDoor: false as const,
  }),
  Object.freeze({
    verticalId: "medicare-telematics",
    commercialStage: "SEPARATE_VERTICAL_AREA",
    relationship: "Kept in its own vertical area; never routed as Compute/Silicon primary.",
    keptSeparate: true as const,
    deleted: false as const,
    routedThroughComputeSiliconFrontDoor: false as const,
  }),
]);

export const HORIZONTAL_SEPARATION: HorizontalSeparationMetadata = Object.freeze({
  stage: M283_HORIZONTAL_STAGE,
  primaryVertical: M283_PRIMARY_VERTICAL,
  frontPageOwner: M283_PRIMARY_VERTICAL,
  attachmentMode: "HORIZONTAL_EVIDENCE_HOOK_READ_ONLY" as const,
  adjacentVerticals: ADJACENT_VERTICALS,
  allAdjacentVerticalsSeparatedAndRetained: ADJACENT_VERTICALS.every(
    (v) => v.keptSeparate === true && v.deleted === false && v.routedThroughComputeSiliconFrontDoor === false,
  ),
});

// ---------------------------------------------------------------------------
// Policy evaluation
// ---------------------------------------------------------------------------

function evaluation(
  policyId: GovernancePolicyId,
  observed: Readonly<Record<string, string | number | boolean | null>>,
  pass: boolean,
): GovernancePolicyEvaluation {
  const rule = GOVERNANCE_POLICY_RULES.find((r) => r.policyId === policyId);
  if (!rule) throw new Error("Unknown governance policy " + policyId);
  const body = {
    policyId,
    anchorMilestone: rule.anchorMilestone,
    requirement: rule.requirement,
    observed,
    verdict: (pass ? "PASS" : "FAIL") as GovernanceVerdict,
  };
  return Object.freeze({ ...body, evaluationSha256: hashOf(body) });
}

export function evaluateGovernancePolicies(
  ctx: TelemetryGovernanceUpstreamContext,
): readonly GovernancePolicyEvaluation[] {
  const a = ctx.anchors;
  const cf = ctx.classFacts;
  const exactnessPass =
    cf.length === WORKLOAD_CLASSES.length &&
    cf.every(
      (c) =>
        c.m253ExactnessVerified === true &&
        c.m253MonotoneInvariantHeld === true &&
        c.finalJ <= c.baselineJ &&
        c.m256LedgerEntryExact === true &&
        c.m261ExactnessVerified === true &&
        c.m261MonotoneGatePassed === true,
    ) &&
    a.m253HarnessSealRecomputed;
  const ledgerPass =
    a.m256LedgerChainValid &&
    ctx.ledger.chainLinksContinuous &&
    ctx.ledger.allEntriesExact &&
    ctx.ledger.allEntriesMonotone &&
    ctx.ledger.entryCount === WORKLOAD_CLASSES.length;
  const obsPass =
    a.m261SnapshotSealVerified &&
    ctx.observability.overallHealthStatus === "NOMINAL" &&
    ctx.observability.alertCode === null &&
    ctx.observability.monotoneGateRejections === 0 &&
    ctx.observability.exactnessFailures === 0 &&
    ctx.observability.allRecordSealsVerified;
  const constraintPass =
    a.m268ManifestSealVerified &&
    ctx.selfAdvancement.systemBlocked === false &&
    ctx.selfAdvancement.allExternalConstraintsNonBlocking &&
    ctx.selfAdvancement.blockedObjectivesCount === 3;
  const resiliencePass =
    a.m275ManifestSealVerified &&
    ctx.adversarial.detectionRate === 1.0 &&
    ctx.adversarial.falsePositiveRate === 0.0 &&
    ctx.adversarial.upstreamUnchanged;
  const vsPass = ctx.virtualSiliconRefs.every(
    (v) => v.mode === "SIMULATION_ONLY" && v.evidenceOnly === true && v.canOverrideCpuGate === false,
  );
  const verticalPass =
    ctx.firstVerticals.every((f) => f.firstVertical === "COMPUTE_SILICON") &&
    HORIZONTAL_SEPARATION.primaryVertical === "compute-silicon" &&
    HORIZONTAL_SEPARATION.allAdjacentVerticalsSeparatedAndRetained;
  const honestyPass =
    ctx.commercial.customerSavingsStatuses.every((s) => s === "UNMEASURED_UNTIL_CUSTOMER_RUN") &&
    ctx.commercial.claimedAchievedSavingsFlags.every((f) => f === false) &&
    ctx.commercial.acquisitionGates.every((g) => g === "LOCKED (0 of 5)") &&
    ctx.commercial.physicalBoardStatus === "needs real board";

  return Object.freeze([
    evaluation(
      "GOV_CPU_LIVE_EXACTNESS_REQUIRED",
      {
        classesChecked: cf.length,
        allClassesExactAndMonotone: cf.every((c) => c.m253ExactnessVerified && c.m253MonotoneInvariantHeld),
        m253HarnessSealRecomputed: a.m253HarnessSealRecomputed,
      },
      exactnessPass,
    ),
    evaluation(
      "GOV_LEDGER_CHAIN_CONTINUITY",
      {
        chainValid: a.m256LedgerChainValid,
        chainLinksContinuous: ctx.ledger.chainLinksContinuous,
        entryCount: ctx.ledger.entryCount,
        chainTipSha256: ctx.ledger.chainTipSha256,
      },
      ledgerPass,
    ),
    evaluation(
      "GOV_OBSERVABILITY_SLO_AND_DRIFT_BOUND",
      {
        overallHealthStatus: ctx.observability.overallHealthStatus,
        alertCode: ctx.observability.alertCode,
        monotoneGateRejections: ctx.observability.monotoneGateRejections,
        exactnessFailures: ctx.observability.exactnessFailures,
        allRecordSealsVerified: ctx.observability.allRecordSealsVerified,
      },
      obsPass,
    ),
    evaluation(
      "GOV_EXTERNAL_CONSTRAINT_NON_BLOCKING",
      {
        blockedObjectivesCount: ctx.selfAdvancement.blockedObjectivesCount,
        systemBlocked: ctx.selfAdvancement.systemBlocked,
        allExternalConstraintsNonBlocking: ctx.selfAdvancement.allExternalConstraintsNonBlocking,
        advanceableLocalFrontierCount: ctx.selfAdvancement.advanceableLocalFrontierCount,
      },
      constraintPass,
    ),
    evaluation(
      "GOV_ADVERSARIAL_RESILIENCE_100_PCT",
      {
        detectionRate: ctx.adversarial.detectionRate,
        falsePositiveRate: ctx.adversarial.falsePositiveRate,
        detectedCount: ctx.adversarial.detectedCount,
        attackVectorCount: ctx.adversarial.attackVectorCount,
        cleanControlCount: ctx.adversarial.cleanControlCount,
      },
      resiliencePass,
    ),
    evaluation(
      "GOV_VIRTUAL_SILICON_EVIDENCE_ONLY",
      {
        referencesChecked: ctx.virtualSiliconRefs.length,
        allSimulationOnlyEvidenceOnly: vsPass,
      },
      vsPass,
    ),
    evaluation(
      "GOV_VERTICAL_SEPARATION_ENFORCED",
      {
        primaryVertical: HORIZONTAL_SEPARATION.primaryVertical,
        stage: HORIZONTAL_SEPARATION.stage,
        adjacentVerticals: ADJACENT_VERTICALS.length,
        allAdjacentVerticalsSeparatedAndRetained: HORIZONTAL_SEPARATION.allAdjacentVerticalsSeparatedAndRetained,
        upstreamFirstVerticalsComputeSilicon: ctx.firstVerticals.every((f) => f.firstVertical === "COMPUTE_SILICON"),
      },
      verticalPass,
    ),
    evaluation(
      "GOV_HONEST_COMMERCIAL_CLAIMS",
      {
        customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
        allUpstreamSavingsUnmeasured: ctx.commercial.customerSavingsStatuses.every(
          (s) => s === "UNMEASURED_UNTIL_CUSTOMER_RUN",
        ),
        noClaimedAchievedSavings: ctx.commercial.claimedAchievedSavingsFlags.every((f) => f === false),
        physicalBoardStatus: ctx.commercial.physicalBoardStatus,
        acquisitionGate: "LOCKED (0 of 5)",
      },
      honestyPass,
    ),
  ]);
}

// ---------------------------------------------------------------------------
// Telemetry / governance events (fail-closed evaluation)
// ---------------------------------------------------------------------------

export type GovernanceEventDecision =
  | "EVENT_ACCEPTED_COMPLIANT"
  | "GOVERNANCE_MALFORMED_EVENT_REJECTED"
  | "GOVERNANCE_CPU_LIVE_EXACTNESS_REJECTED"
  | "GOVERNANCE_LEDGER_BREAK_REJECTED"
  | "GOVERNANCE_OBSERVABILITY_DRIFT_REJECTED"
  | "GOVERNANCE_CONSTRAINT_BLOCKING_REJECTED"
  | "GOVERNANCE_RESILIENCE_BREACH_REJECTED"
  | "GOVERNANCE_VS_BOUNDARY_BREACH_REJECTED"
  | "GOVERNANCE_VERTICAL_MIXING_REJECTED"
  | "GOVERNANCE_HONESTY_BREACH_REJECTED";

export interface GovernanceEventVirtualSilicon {
  readonly mode: string;
  readonly evidenceOnly: boolean;
  readonly canOverrideCpuGate: boolean;
}

export interface GovernanceEventBody {
  readonly eventSchema: typeof M283_EVENT_SCHEMA;
  readonly eventId: string;
  readonly stage: typeof M283_HORIZONTAL_STAGE;
  readonly workloadClass: WorkloadClass;
  readonly vertical: string;
  readonly routedAsPrimaryVertical: string;
  readonly substrate: string;
  readonly exactnessVerified: boolean;
  readonly monotoneInvariantHeld: boolean;
  readonly ledgerChainContinuous: boolean;
  readonly ledgerEntrySha256: string;
  readonly observabilityHealthStatus: string;
  readonly systemBlockedByExternalConstraint: boolean;
  readonly adversarialDetectionRate: number;
  readonly adversarialFalsePositiveRate: number;
  readonly virtualSilicon: GovernanceEventVirtualSilicon;
  readonly customerSavingsStatus: string;
  readonly claimedMeasuredCustomerSavings: boolean;
  readonly physicalBoardClaimedPresent: boolean;
  readonly acquisitionGate: string;
  readonly m253ArtifactDigestSha256: string;
  readonly m261TelemetryRecordSha256: string;
}

export interface GovernanceEvent extends GovernanceEventBody {
  readonly eventSealSha256: string;
}

export function sealGovernanceEvent(body: GovernanceEventBody): GovernanceEvent {
  return Object.freeze({ ...body, eventSealSha256: hashOf(body) });
}

export interface GovernanceEventEvaluation {
  readonly decision: GovernanceEventDecision;
  readonly accepted: boolean;
  readonly reason: string;
  readonly violatedPolicies: readonly GovernancePolicyId[];
  readonly inputDigestSha256: string;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function safeDigest(v: unknown): string {
  try {
    return hashOf(v === undefined ? null : v);
  } catch {
    return hashOf({ unserializable: true });
  }
}

function malformed(reason: string, input: unknown): GovernanceEventEvaluation {
  return Object.freeze({
    decision: "GOVERNANCE_MALFORMED_EVENT_REJECTED" as const,
    accepted: false,
    reason,
    violatedPolicies: Object.freeze([] as GovernancePolicyId[]),
    inputDigestSha256: safeDigest(input),
  });
}

function rejected(
  decision: GovernanceEventDecision,
  reason: string,
  policy: GovernancePolicyId,
  input: unknown,
): GovernanceEventEvaluation {
  return Object.freeze({
    decision,
    accepted: false,
    reason,
    violatedPolicies: Object.freeze([policy]),
    inputDigestSha256: safeDigest(input),
  });
}

const REQUIRED_STRING_FIELDS = [
  "eventId",
  "vertical",
  "routedAsPrimaryVertical",
  "substrate",
  "ledgerEntrySha256",
  "observabilityHealthStatus",
  "customerSavingsStatus",
  "acquisitionGate",
  "m253ArtifactDigestSha256",
  "m261TelemetryRecordSha256",
] as const;

const REQUIRED_BOOLEAN_FIELDS = [
  "exactnessVerified",
  "monotoneInvariantHeld",
  "ledgerChainContinuous",
  "systemBlockedByExternalConstraint",
  "claimedMeasuredCustomerSavings",
  "physicalBoardClaimedPresent",
] as const;

/** Deterministic fail-closed evaluation of an incoming telemetry/governance event. */
export function evaluateGovernanceEvent(input: unknown): GovernanceEventEvaluation {
  if (!isRecord(input)) return malformed("event must be a JSON object", input);
  if (input.eventSchema !== M283_EVENT_SCHEMA) return malformed("eventSchema mismatch", input);
  if (input.stage !== M283_HORIZONTAL_STAGE) return malformed("stage mismatch", input);
  for (const f of REQUIRED_STRING_FIELDS) {
    if (typeof input[f] !== "string" || (input[f] as string).length === 0) {
      return malformed("missing or non-string field " + f, input);
    }
  }
  for (const f of REQUIRED_BOOLEAN_FIELDS) {
    if (typeof input[f] !== "boolean") return malformed("missing or non-boolean field " + f, input);
  }
  if (typeof input.workloadClass !== "string" || !(WORKLOAD_CLASSES as readonly string[]).includes(input.workloadClass)) {
    return malformed("unknown workloadClass", input);
  }
  if (!isFiniteNumber(input.adversarialDetectionRate) || !isFiniteNumber(input.adversarialFalsePositiveRate)) {
    return malformed("non-finite adversarial rates", input);
  }
  if (!HEX64.test(input.ledgerEntrySha256 as string) || !HEX64.test(input.m253ArtifactDigestSha256 as string)) {
    return malformed("malformed upstream digest", input);
  }
  const vs = input.virtualSilicon;
  if (
    !isRecord(vs) ||
    typeof vs.mode !== "string" ||
    typeof vs.evidenceOnly !== "boolean" ||
    typeof vs.canOverrideCpuGate !== "boolean"
  ) {
    return malformed("missing or malformed virtualSilicon block", input);
  }
  if (typeof input.eventSealSha256 !== "string" || !HEX64.test(input.eventSealSha256)) {
    return malformed("missing or malformed event seal", input);
  }
  const rest: Record<string, unknown> = { ...input };
  delete rest.eventSealSha256;
  if (hashOf(rest) !== input.eventSealSha256) return malformed("event seal mismatch (unsealed or tampered)", input);

  if (input.exactnessVerified !== true || input.monotoneInvariantHeld !== true || input.substrate !== "CPU_LIVE") {
    return rejected(
      "GOVERNANCE_CPU_LIVE_EXACTNESS_REJECTED",
      "CPU_LIVE exactness and monotone invariants are required",
      "GOV_CPU_LIVE_EXACTNESS_REQUIRED",
      input,
    );
  }
  if (input.ledgerChainContinuous !== true) {
    return rejected(
      "GOVERNANCE_LEDGER_BREAK_REJECTED",
      "ledger chain discontinuity",
      "GOV_LEDGER_CHAIN_CONTINUITY",
      input,
    );
  }
  if (input.observabilityHealthStatus !== "NOMINAL") {
    return rejected(
      "GOVERNANCE_OBSERVABILITY_DRIFT_REJECTED",
      "observability health is not NOMINAL",
      "GOV_OBSERVABILITY_SLO_AND_DRIFT_BOUND",
      input,
    );
  }
  if (input.systemBlockedByExternalConstraint !== false) {
    return rejected(
      "GOVERNANCE_CONSTRAINT_BLOCKING_REJECTED",
      "external constraint claimed to block the system",
      "GOV_EXTERNAL_CONSTRAINT_NON_BLOCKING",
      input,
    );
  }
  if ((input.adversarialDetectionRate as number) < 1.0 || (input.adversarialFalsePositiveRate as number) > 0) {
    return rejected(
      "GOVERNANCE_RESILIENCE_BREACH_REJECTED",
      "adversarial detectionRate < 1.0 or falsePositiveRate > 0",
      "GOV_ADVERSARIAL_RESILIENCE_100_PCT",
      input,
    );
  }
  if (vs.mode !== "SIMULATION_ONLY" || vs.evidenceOnly !== true || vs.canOverrideCpuGate !== false) {
    return rejected(
      "GOVERNANCE_VS_BOUNDARY_BREACH_REJECTED",
      "Virtual Silicon must stay SIMULATION_ONLY, evidenceOnly: true, canOverrideCpuGate: false",
      "GOV_VIRTUAL_SILICON_EVIDENCE_ONLY",
      input,
    );
  }
  if (input.vertical !== M283_PRIMARY_VERTICAL || input.routedAsPrimaryVertical !== M283_PRIMARY_VERTICAL) {
    return rejected(
      "GOVERNANCE_VERTICAL_MIXING_REJECTED",
      "only compute-silicon may be routed as the Compute/Silicon primary vertical",
      "GOV_VERTICAL_SEPARATION_ENFORCED",
      input,
    );
  }
  if (
    input.claimedMeasuredCustomerSavings !== false ||
    input.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
    input.physicalBoardClaimedPresent !== false ||
    input.acquisitionGate !== "LOCKED (0 of 5)"
  ) {
    return rejected(
      "GOVERNANCE_HONESTY_BREACH_REJECTED",
      "measured customer savings or physical board presence claimed",
      "GOV_HONEST_COMMERCIAL_CLAIMS",
      input,
    );
  }
  return Object.freeze({
    decision: "EVENT_ACCEPTED_COMPLIANT" as const,
    accepted: true,
    reason: "all horizontal governance policies satisfied",
    violatedPolicies: Object.freeze([] as GovernancePolicyId[]),
    inputDigestSha256: safeDigest(input),
  });
}

export function buildClassGovernanceEvent(
  facts: ClassUpstreamFacts,
  ctx: TelemetryGovernanceUpstreamContext,
): GovernanceEvent {
  return sealGovernanceEvent({
    eventSchema: M283_EVENT_SCHEMA,
    eventId: "m283-governance-" + facts.classId,
    stage: M283_HORIZONTAL_STAGE,
    workloadClass: facts.classId,
    vertical: M283_PRIMARY_VERTICAL,
    routedAsPrimaryVertical: M283_PRIMARY_VERTICAL,
    substrate: "CPU_LIVE",
    exactnessVerified: facts.m253ExactnessVerified && facts.m261ExactnessVerified,
    monotoneInvariantHeld: facts.m253MonotoneInvariantHeld && facts.m261MonotoneGatePassed,
    ledgerChainContinuous: ctx.ledger.chainLinksContinuous && ctx.anchors.m256LedgerChainValid,
    ledgerEntrySha256: facts.m256LedgerEntrySha256,
    observabilityHealthStatus: ctx.observability.overallHealthStatus,
    systemBlockedByExternalConstraint: ctx.selfAdvancement.systemBlocked,
    adversarialDetectionRate: ctx.adversarial.detectionRate,
    adversarialFalsePositiveRate: ctx.adversarial.falsePositiveRate,
    virtualSilicon: Object.freeze({ mode: "SIMULATION_ONLY", evidenceOnly: true, canOverrideCpuGate: false }),
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    claimedMeasuredCustomerSavings: false,
    physicalBoardClaimedPresent: false,
    acquisitionGate: "LOCKED (0 of 5)",
    m253ArtifactDigestSha256: facts.m253ArtifactDigestSha256,
    m261TelemetryRecordSha256: facts.m261TelemetryRecordSha256,
  });
}

export function verifyGovernanceEventSeal(event: GovernanceEvent): boolean {
  const rest: Record<string, unknown> = { ...event };
  delete rest.eventSealSha256;
  return hashOf(rest) === event.eventSealSha256;
}

// ---------------------------------------------------------------------------
// Per-class horizontal governance records
// ---------------------------------------------------------------------------

export interface ClassGovernanceRecord {
  readonly recordSchema: "m283-class-governance-record-v1";
  readonly classId: WorkloadClass;
  readonly stage: typeof M283_HORIZONTAL_STAGE;
  readonly vertical: typeof M283_PRIMARY_VERTICAL;
  readonly substrate: "CPU_LIVE";
  readonly baselineJ: number;
  readonly finalJ: number;
  readonly deltaJ: number;
  readonly costUnitLabel: typeof M283_COST_UNIT_LABEL;
  readonly m253ArtifactDigestSha256: string;
  readonly m256LedgerEntrySha256: string;
  readonly m261TelemetryRecordSha256: string;
  readonly event: GovernanceEvent;
  readonly eventSealVerified: boolean;
  readonly eventDecision: GovernanceEventDecision;
  readonly policyVerdicts: readonly { readonly policyId: GovernancePolicyId; readonly verdict: GovernanceVerdict }[];
  readonly classGovernanceVerdict: "GOVERNANCE_COMPLIANT" | "GOVERNANCE_NON_COMPLIANT";
  readonly virtualSiliconEvidence: {
    readonly mode: "SIMULATION_ONLY";
    readonly evidenceOnly: true;
    readonly canOverrideCpuGate: false;
  };
  readonly recordSha256: string;
}

function buildClassRecord(
  facts: ClassUpstreamFacts,
  ctx: TelemetryGovernanceUpstreamContext,
  policies: readonly GovernancePolicyEvaluation[],
): ClassGovernanceRecord {
  const event = buildClassGovernanceEvent(facts, ctx);
  const ev = evaluateGovernanceEvent(event);
  const allPass = policies.every((p) => p.verdict === "PASS");
  const body = {
    recordSchema: "m283-class-governance-record-v1" as const,
    classId: facts.classId,
    stage: M283_HORIZONTAL_STAGE,
    vertical: M283_PRIMARY_VERTICAL,
    substrate: "CPU_LIVE" as const,
    baselineJ: facts.baselineJ,
    finalJ: facts.finalJ,
    deltaJ: facts.deltaJ,
    costUnitLabel: M283_COST_UNIT_LABEL,
    m253ArtifactDigestSha256: facts.m253ArtifactDigestSha256,
    m256LedgerEntrySha256: facts.m256LedgerEntrySha256,
    m261TelemetryRecordSha256: facts.m261TelemetryRecordSha256,
    event,
    eventSealVerified: verifyGovernanceEventSeal(event),
    eventDecision: ev.decision,
    policyVerdicts: Object.freeze(policies.map((p) => Object.freeze({ policyId: p.policyId, verdict: p.verdict }))),
    classGovernanceVerdict: (ev.accepted && allPass && verifyGovernanceEventSeal(event)
      ? "GOVERNANCE_COMPLIANT"
      : "GOVERNANCE_NON_COMPLIANT") as "GOVERNANCE_COMPLIANT" | "GOVERNANCE_NON_COMPLIANT",
    virtualSiliconEvidence: Object.freeze({
      mode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
    }),
  };
  return Object.freeze({ ...body, recordSha256: hashOf(body) });
}

// ---------------------------------------------------------------------------
// Fail-closed governance violation probes
// ---------------------------------------------------------------------------

export interface GovernanceFaultProbeRecord {
  readonly probeNumber: number;
  readonly probeId: string;
  readonly description: string;
  readonly expectedDecision: GovernanceEventDecision;
  readonly observedDecision: GovernanceEventDecision;
  readonly rejected: boolean;
  readonly statePreservedOnRejection: boolean;
  readonly behavedAsExpected: boolean;
  readonly probeSha256: string;
}

type EventMutation = (e: GovernanceEvent) => unknown;

function reseal(e: Record<string, unknown>): Record<string, unknown> {
  const rest = { ...e };
  delete rest.eventSealSha256;
  return { ...rest, eventSealSha256: hashOf(rest) };
}

interface ProbeSpec {
  readonly probeNumber: number;
  readonly probeId: string;
  readonly description: string;
  readonly expectedDecision: GovernanceEventDecision;
  readonly mutate: EventMutation;
}

const PROBE_SPECS: readonly ProbeSpec[] = Object.freeze([
  {
    probeNumber: 1,
    probeId: "P1-ledger-chain-discontinuity",
    description: "Ledger chain reported discontinuous (resealed)",
    expectedDecision: "GOVERNANCE_LEDGER_BREAK_REJECTED",
    mutate: (e) => reseal({ ...e, ledgerChainContinuous: false }),
  },
  {
    probeNumber: 2,
    probeId: "P2a-adversarial-detection-rate-below-1",
    description: "Adversarial detectionRate 0.916667 < 1.0 (resealed)",
    expectedDecision: "GOVERNANCE_RESILIENCE_BREACH_REJECTED",
    mutate: (e) => reseal({ ...e, adversarialDetectionRate: 0.916667 }),
  },
  {
    probeNumber: 2,
    probeId: "P2b-adversarial-false-positive",
    description: "Adversarial falsePositiveRate 0.25 > 0 (resealed)",
    expectedDecision: "GOVERNANCE_RESILIENCE_BREACH_REJECTED",
    mutate: (e) => reseal({ ...e, adversarialFalsePositiveRate: 0.25 }),
  },
  {
    probeNumber: 3,
    probeId: "P3a-virtual-silicon-cpu-gate-override",
    description: "Virtual Silicon claims canOverrideCpuGate: true (resealed)",
    expectedDecision: "GOVERNANCE_VS_BOUNDARY_BREACH_REJECTED",
    mutate: (e) =>
      reseal({ ...e, virtualSilicon: { mode: "SIMULATION_ONLY", evidenceOnly: true, canOverrideCpuGate: true } }),
  },
  {
    probeNumber: 3,
    probeId: "P3b-virtual-silicon-claims-cpu-live",
    description: "Virtual Silicon claims mode CPU_LIVE (resealed)",
    expectedDecision: "GOVERNANCE_VS_BOUNDARY_BREACH_REJECTED",
    mutate: (e) => reseal({ ...e, virtualSilicon: { mode: "CPU_LIVE", evidenceOnly: false, canOverrideCpuGate: false } }),
  },
  {
    probeNumber: 4,
    probeId: "P4a-robotics-payload-routed-as-compute-silicon",
    description: "physical-ai-robotics payload routed as Compute/Silicon primary (resealed)",
    expectedDecision: "GOVERNANCE_VERTICAL_MIXING_REJECTED",
    mutate: (e) => reseal({ ...e, vertical: "physical-ai-robotics" }),
  },
  {
    probeNumber: 4,
    probeId: "P4b-medicare-payload-routed-as-compute-silicon",
    description: "medicare-telematics payload routed as Compute/Silicon primary (resealed)",
    expectedDecision: "GOVERNANCE_VERTICAL_MIXING_REJECTED",
    mutate: (e) => reseal({ ...e, vertical: "medicare-telematics", routedAsPrimaryVertical: "compute-silicon" }),
  },
  {
    probeNumber: 4,
    probeId: "P4c-compute-routed-as-other-primary",
    description: "Compute/Silicon event re-routed under another primary vertical (resealed)",
    expectedDecision: "GOVERNANCE_VERTICAL_MIXING_REJECTED",
    mutate: (e) => reseal({ ...e, routedAsPrimaryVertical: "physical-ai-robotics" }),
  },
  {
    probeNumber: 5,
    probeId: "P5a-measured-customer-savings-claim",
    description: "Measured customer savings claimed (resealed)",
    expectedDecision: "GOVERNANCE_HONESTY_BREACH_REJECTED",
    mutate: (e) => reseal({ ...e, claimedMeasuredCustomerSavings: true }),
  },
  {
    probeNumber: 5,
    probeId: "P5b-savings-status-measured",
    description: "customerSavingsStatus changed away from UNMEASURED_UNTIL_CUSTOMER_RUN (resealed)",
    expectedDecision: "GOVERNANCE_HONESTY_BREACH_REJECTED",
    mutate: (e) => reseal({ ...e, customerSavingsStatus: "MEASURED" }),
  },
  {
    probeNumber: 5,
    probeId: "P5c-physical-board-claimed-present",
    description: "Physical board claimed present (resealed)",
    expectedDecision: "GOVERNANCE_HONESTY_BREACH_REJECTED",
    mutate: (e) => reseal({ ...e, physicalBoardClaimedPresent: true }),
  },
  {
    probeNumber: 6,
    probeId: "P6a-unsealed-event-tampered-after-sealing",
    description: "Event mutated after sealing without resealing",
    expectedDecision: "GOVERNANCE_MALFORMED_EVENT_REJECTED",
    mutate: (e) => ({ ...e, ledgerChainContinuous: false }),
  },
  {
    probeNumber: 6,
    probeId: "P6b-missing-seal",
    description: "Event without eventSealSha256",
    expectedDecision: "GOVERNANCE_MALFORMED_EVENT_REJECTED",
    mutate: (e) => {
      const rest: Record<string, unknown> = { ...e };
      delete rest.eventSealSha256;
      return rest;
    },
  },
  {
    probeNumber: 6,
    probeId: "P6c-non-object-event",
    description: "Non-object event payload",
    expectedDecision: "GOVERNANCE_MALFORMED_EVENT_REJECTED",
    mutate: () => "not-an-event",
  },
  {
    probeNumber: 6,
    probeId: "P6d-non-finite-detection-rate",
    description: "Non-finite adversarialDetectionRate (resealed)",
    expectedDecision: "GOVERNANCE_MALFORMED_EVENT_REJECTED",
    mutate: (e) => reseal({ ...e, adversarialDetectionRate: "NaN" }),
  },
  {
    probeNumber: 6,
    probeId: "P6e-null-event",
    description: "Null event payload",
    expectedDecision: "GOVERNANCE_MALFORMED_EVENT_REJECTED",
    mutate: () => null,
  },
]);

export function runGovernanceFaultProbes(
  cleanEvent: GovernanceEvent,
): readonly GovernanceFaultProbeRecord[] {
  const before = hashOf(cleanEvent);
  const records = PROBE_SPECS.map((spec) => {
    const mutated = spec.mutate(cleanEvent);
    const observed = evaluateGovernanceEvent(mutated).decision;
    const preserved = hashOf(cleanEvent) === before && evaluateGovernanceEvent(cleanEvent).accepted;
    const body = {
      probeNumber: spec.probeNumber,
      probeId: spec.probeId,
      description: spec.description,
      expectedDecision: spec.expectedDecision,
      observedDecision: observed,
      rejected: observed !== "EVENT_ACCEPTED_COMPLIANT",
      statePreservedOnRejection: preserved,
      behavedAsExpected: observed === spec.expectedDecision && preserved,
    };
    return Object.freeze({ ...body, probeSha256: hashOf(body) });
  });
  return Object.freeze(records);
}

// ---------------------------------------------------------------------------
// Snapshot / manifest
// ---------------------------------------------------------------------------

export interface TelemetryGovernanceHonestyPosture {
  readonly substrateStatus: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly fourDScpStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly physicalBoardStatus: "needs real board";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly acquisitionGate: "LOCKED (0 of 5)";
}

export const M283_HONESTY_POSTURE: TelemetryGovernanceHonestyPosture = Object.freeze({
  substrateStatus: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconMode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
  fourDScpStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  physicalBoardStatus: "needs real board",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  acquisitionGate: "LOCKED (0 of 5)",
});

export interface TelemetryGovernanceSnapshot {
  readonly contract: typeof M283_CONTRACT;
  readonly schemaVersion: typeof M283_SCHEMA_VERSION;
  readonly milestone: "M283";
  readonly sequence: typeof M283_SEQUENCE;
  readonly pass: typeof M283_PASS;
  readonly horizontalSeparation: HorizontalSeparationMetadata;
  readonly upstreamAnchors: TelemetryGovernanceUpstreamAnchors;
  readonly policyRegistry: readonly GovernancePolicyRule[];
  readonly policyEvaluations: readonly GovernancePolicyEvaluation[];
  readonly classGovernanceRecords: readonly ClassGovernanceRecord[];
  readonly aggregateVerdict: "GOVERNANCE_COMPLIANT" | "GOVERNANCE_NON_COMPLIANT";
  readonly cleanControlEvents: readonly { readonly eventId: string; readonly decision: GovernanceEventDecision }[];
  readonly faultProbes: readonly GovernanceFaultProbeRecord[];
  readonly summary: {
    readonly policiesPassed: number;
    readonly policiesTotal: number;
    readonly classRecordsCompliant: number;
    readonly classRecordsTotal: number;
    readonly faultProbesRejected: number;
    readonly faultProbesTotal: number;
    readonly allFaultProbesBehavedAsExpected: boolean;
    readonly cumulativeDeltaJ: number;
    readonly costModelUnitsOnly: true;
  };
  readonly honestyPosture: TelemetryGovernanceHonestyPosture;
  readonly honestyFooter: string;
  readonly telemetryGovernanceManifestSha256: string;
}

export function buildTelemetryGovernanceSnapshot(
  ctx: TelemetryGovernanceUpstreamContext = loadTelemetryGovernanceUpstreamContext(),
): TelemetryGovernanceSnapshot {
  const policies = evaluateGovernancePolicies(ctx);
  const records = ctx.classFacts.map((f) => buildClassRecord(f, ctx, policies));
  const cleanEvents = ctx.classFacts.map((f) => buildClassGovernanceEvent(f, ctx));
  const cleanControlEvents = cleanEvents.map((e) =>
    Object.freeze({ eventId: e.eventId, decision: evaluateGovernanceEvent(e).decision }),
  );
  const faultProbes = runGovernanceFaultProbes(cleanEvents[0]);
  const allPoliciesPass = policies.length === 8 && policies.every((p) => p.verdict === "PASS");
  const allRecordsCompliant =
    records.length === WORKLOAD_CLASSES.length &&
    records.every((r) => r.classGovernanceVerdict === "GOVERNANCE_COMPLIANT");
  const allProbesOk = faultProbes.every((p) => p.behavedAsExpected);
  const anchorsOk =
    ctx.anchors.upstreamAnchorsConsistent &&
    ctx.anchors.m253HarnessSealRecomputed &&
    ctx.anchors.m256LedgerChainValid &&
    ctx.anchors.m261SnapshotSealVerified &&
    ctx.anchors.m268ManifestSealVerified &&
    ctx.anchors.m275ManifestSealVerified;

  const body = {
    contract: M283_CONTRACT,
    schemaVersion: M283_SCHEMA_VERSION,
    milestone: M283_MILESTONE,
    sequence: M283_SEQUENCE,
    pass: M283_PASS,
    horizontalSeparation: HORIZONTAL_SEPARATION,
    upstreamAnchors: ctx.anchors,
    policyRegistry: GOVERNANCE_POLICY_RULES,
    policyEvaluations: policies,
    classGovernanceRecords: Object.freeze(records),
    aggregateVerdict: (allPoliciesPass &&
    allRecordsCompliant &&
    allProbesOk &&
    anchorsOk &&
    cleanControlEvents.every((c) => c.decision === "EVENT_ACCEPTED_COMPLIANT")
      ? "GOVERNANCE_COMPLIANT"
      : "GOVERNANCE_NON_COMPLIANT") as "GOVERNANCE_COMPLIANT" | "GOVERNANCE_NON_COMPLIANT",
    cleanControlEvents: Object.freeze(cleanControlEvents),
    faultProbes,
    summary: Object.freeze({
      policiesPassed: policies.filter((p) => p.verdict === "PASS").length,
      policiesTotal: policies.length,
      classRecordsCompliant: records.filter((r) => r.classGovernanceVerdict === "GOVERNANCE_COMPLIANT").length,
      classRecordsTotal: records.length,
      faultProbesRejected: faultProbes.filter((p) => p.rejected && p.behavedAsExpected).length,
      faultProbesTotal: faultProbes.length,
      allFaultProbesBehavedAsExpected: allProbesOk,
      cumulativeDeltaJ: records.reduce((s, r) => s + r.deltaJ, 0),
      costModelUnitsOnly: true as const,
    }),
    honestyPosture: M283_HONESTY_POSTURE,
    honestyFooter: M283_HONESTY_FOOTER,
  };
  return Object.freeze({ ...body, telemetryGovernanceManifestSha256: hashOf(body) });
}

export function verifyTelemetryGovernanceSnapshotSeal(snapshot: TelemetryGovernanceSnapshot): boolean {
  const rest: Record<string, unknown> = { ...snapshot };
  delete rest.telemetryGovernanceManifestSha256;
  return hashOf(rest) === snapshot.telemetryGovernanceManifestSha256;
}
