/**
 * M619 - Deterministic Post-L_2 Frontiers payload builder.
 * Pass 3, PR 2 of 5 in the M608-M622 Post-L_2 Frontiers sequence.
 *
 * Lives outside route.ts because Next.js route modules may export only handlers and route config.
 *
 * M623 live wiring: Pass 1 (M608-M612) and Pass 2 (M613-M617) are landed on main, so this payload
 * now reads their gates live through m623-frontiers-live-wiring.ts and presents all three frontiers
 * with their verified metrics and honest caveats:
 *   1. Recursive meta-learning L_2 -> L_3 (M612 gate): L_2 constructed L_3 and L_3 improved the
 *      process that constructs L_2 against the catalog-order L_2_baseline. N = 1 is NOT_PROMOTED;
 *      against the stronger telemetry-frequency chain L_2, L_3 is NOT_PROMOTED at N = 10.
 *   2. Open-ended domain transfer (M617 gate, M616 sealed ledger): structural primitives induced
 *      from raw traces in genuinely new environments with zero manually authored primitives.
 *   3. Independent real-world validation: the M618 protocol is ready; no independent external
 *      customer run has been ingested, so customer savings stay UNMEASURED_UNTIL_CUSTOMER_RUN.
 */

import { canonicalSha256, deepFreeze } from "@/lib/multigen-successor/m563-disjoint-workload-taxonomy";
import { buildM583Manifest, runStructuralMemory } from "@/lib/material-z/m583-structural-memory-work-hardening";
import { buildM584Manifest, verifyMaterialZHashChain } from "@/lib/material-z/m584-material-z-sealed-ledger";
import { buildM598Manifest } from "@/lib/material-z-e3/m598-endogenous-learning-architecture";
import { buildM600Manifest } from "@/lib/material-z-e3/m600-e3-sealed-merkle-ledger";
import {
  buildM618Manifest,
  FRONTIERS_HONESTY_FOOTER,
  type ExternalValidationReceipt,
} from "@/lib/material-z-frontiers/m618-independent-external-validation-kit";
import { buildM623LiveFrontiers } from "@/lib/material-z-frontiers/m623-frontiers-live-wiring";

export const M619_CONTRACT = "aethel.material-z-frontiers.m619-frontiers-api/1" as const;

export const FRONTIERS_SECTIONS = Object.freeze(["summary", "l3", "open-ended", "validation", "ledger", "honesty"] as const);
export type FrontiersSection = "full" | (typeof FRONTIERS_SECTIONS)[number];

const ALLOWED_SECTIONS = new Set<string>(["full", ...FRONTIERS_SECTIONS]);

type ParsedQuery =
  | { readonly ok: true; readonly section: FrontiersSection }
  | { readonly ok: false; readonly errorCode: "INVALID_QUERY_PARAMETERS_FAIL_CLOSED"; readonly reason: string };

export function parseFrontiersQuery(searchParams: URLSearchParams): ParsedQuery {
  const seen = new Set<string>();
  for (const [key] of searchParams.entries()) {
    if (key !== "section") {
      return { ok: false, errorCode: "INVALID_QUERY_PARAMETERS_FAIL_CLOSED", reason: "Unknown query parameter: " + key };
    }
    if (seen.has(key)) {
      return { ok: false, errorCode: "INVALID_QUERY_PARAMETERS_FAIL_CLOSED", reason: "Duplicate query parameter: " + key };
    }
    seen.add(key);
  }
  const rawSection = searchParams.get("section");
  if (rawSection === null) return { ok: true, section: "full" };
  if (!ALLOWED_SECTIONS.has(rawSection)) {
    return { ok: false, errorCode: "INVALID_QUERY_PARAMETERS_FAIL_CLOSED", reason: "Invalid section value: " + rawSection };
  }
  return { ok: true, section: rawSection as FrontiersSection };
}

function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

function receiptView(r: ExternalValidationReceipt): Record<string, unknown> {
  return {
    bundleId: r.bundleId,
    evaluatorId: r.evaluatorId,
    declaredOrigin: r.declaredOrigin,
    evidenceClass: r.evidenceClass,
    substrate: r.substrate,
    workloadCount: r.rows.length,
    allOutputsMatchEvaluatorOracle:
      r.rows.every((row) => row.coldMatchesEvaluatorOracle && row.aethelMatchesEvaluatorOracle),
    economicUnitCostModel: r.economicUnitCostModel,
    economicOutcomeBasis: r.economicOutcomeBasis,
    coldArm: r.coldArm,
    aethelArm: r.aethelArm,
    constructReductionAethelVsCold: r.constructReductionAethelVsCold,
    n1EconomicDeltaUsd: r.n1EconomicDeltaUsd,
    n10EconomicDeltaUsd: r.n10EconomicDeltaUsd,
    customerSavingsStatus: r.customerSavingsStatus,
    externalRealWorldValidationStatus: r.externalRealWorldValidationStatus,
    externalValidationReceiptSha256: r.externalValidationReceiptSha256,
    rows: r.rows,
  };
}

function buildFrontiersPayloadUncached(): Record<string, unknown> {
  const m583 = buildM583Manifest();
  const m584 = buildM584Manifest();
  const run = runStructuralMemory();
  const m598 = buildM598Manifest();
  const m600 = buildM600Manifest();
  const m618 = buildM618Manifest();
  const internal = m618.internalReferenceReceipt;
  const external = m618.externalDeclaredReceipt;

  const snapshots = run.snapshots.map((s) =>
    Object.freeze({
      snapshotId: s.snapshotId,
      recordCount: s.recordCount,
      negativePriorCount: s.negativePriorCount,
      nonWinCount: s.nonWinCount,
      sealedStoreVerified: s.sealedStoreVerified,
      storeSha256: s.storeSha256,
    }),
  );

  const live = buildM623LiveFrontiers();
  const liveL3 = live.l3;
  const liveOe = live.openEnded;
  const liveLedger = live.ledger;

  const l3 = {
    frontier: "RECURSIVE_META_LEARNING_L2_TO_L3",
    question: "Can L_2 construct L_3, and can L_3 improve the process that constructs L_2?",
    landedLearnerProgression: "L_0 -> L_1 -> L_2",
    landedLearnerMilestone: "M598",
    landedLearnerManifestSha256: m598.m598ManifestSha256,
    sealedMemorySnapshots: snapshots,
    liveWiringMilestone: liveL3.liveWiringMilestone,
    sourceGateMilestone: liveL3.sourceGateMilestone,
    substrate: liveL3.substrate,
    statusOnThisSurface: liveL3.gateVerdict,
    l3ConstructedByL2: liveL3.constructionVerdict,
    l3ImprovesL2ConstructionProcess: liveL3.improvementVerdict,
    l3GateSha256: liveL3.l3GateSha256,
    selectedMetaConstructorId: liveL3.selectedMetaConstructorId,
    cL3Construct: liveL3.cL3Construct,
    selectedSourceOracleExactPct: liveL3.selectedSourceOracleExactPct,
    rejectedCandidatesPreserved: liveL3.rejectedCandidatesPreserved,
    heldOutComparison: {
      baselineLearnerId: liveL3.baselineLearnerId,
      baselineEpisodeTotalCost: liveL3.baselineEpisodeTotalCost,
      fromL3LearnerId: liveL3.fromL3LearnerId,
      fromL3EpisodeTotalCost: liveL3.fromL3EpisodeTotalCost,
      heldOutCostReductionPct: liveL3.heldOutCostReductionPct,
    },
    fullCostAccounting: {
      chargesFullCL3Construct: true,
      n1NetGainPct: liveL3.n1NetGainPct,
      n1Verdict: liveL3.n1Verdict,
      n10NetGainPct: liveL3.n10NetGainPct,
      n10Verdict: liveL3.n10Verdict,
      nStarL3: liveL3.nStarL3,
    },
    strongerBaselineCaveat: {
      comparison: "L_3 versus the stronger telemetry-frequency chain L_2",
      chainL2EpisodeCost: liveL3.chainL2EpisodeCost,
      n10Verdict: liveL3.l3VsChainL2AtHorizon,
      breakEvenN: liveL3.nStarL3VsChainL2,
    },
    rollbacks: liveL3.rollbacks,
    rollbacksFailClosed: liveL3.rollbacksFailClosed,
    recursionStopVerdict: liveL3.recursionStopVerdict,
    overclaimRejected: liveL3.overclaimRejected,
    cheatRejected: liveL3.cheatRejected,
    accountingRequirement:
      "The L_3 result charges the full meta-construction cost of building L_3 (C_L3_construct) and keeps N = 1 honest.",
    scopeBoundary:
      "Live CPU_LIVE evidence on deterministic internal held-out families: L_2 constructed L_3, and L_2 built by L_3 cut held-out episode cost versus the catalog-order L_2_baseline, PROMOTED at N = 10 after charging C_L3_construct. N = 1 is NOT_PROMOTED. Against the stronger telemetry-frequency chain L_2, L_3 is NOT_PROMOTED at N = 10 and breaks even only at a later horizon. Recursion stops honestly at L_4. This is engineering evidence, not a customer result.",
  };

  const openEnded = {
    frontier: "OPEN_ENDED_DOMAIN_TRANSFER_WITHOUT_MANUAL_PRIMITIVES",
    question:
      "Can the same learning architecture operate in genuinely new environments without manually defining structural primitives?",
    landedDiscoveryMilestone: "M596",
    landedDiscoveryBoundary:
      "Landed strategy discovery (M596) composes strategies from a fixed, manually defined primitive vocabulary. The open-ended frontier instead induces structural primitives from raw execution traces.",
    liveWiringMilestone: liveOe.liveWiringMilestone,
    sourceGateMilestone: liveOe.sourceGateMilestone,
    substrate: liveOe.substrate,
    statusOnThisSurface: liveOe.gateVerdict,
    primitiveInductionInUnseenEnvironments: liveOe.gateVerdict,
    openEndedGateSha256: liveOe.openEndedGateSha256,
    m617ManifestSha256: liveOe.m617ManifestSha256,
    corePairsDisjoint: liveOe.corePairsDisjoint,
    zeroManualPrimitivesVerified: liveOe.zeroManualPrimitivesVerified,
    inducedPrimitiveFamilies: liveOe.inducedPrimitiveFamilies,
    sourcePromotedCount: liveOe.sourcePromotedCount,
    coreOracleExact: liveOe.coreOracleExactCount + "/" + liveOe.coreEnvironmentCount,
    oodRejectedSpuriousCount: liveOe.oodRejectedSpuriousCount,
    oodPromotedCount: liveOe.oodPromotedCount,
    fullCostAccounting: {
      chargesInductionCost: true,
      coldAggregateInductionPlusConstruct: liveOe.coldAggregateInductionPlusConstruct,
      transferAggregateInductionPlusConstruct: liveOe.transferAggregateInductionPlusConstruct,
      inductionPlusConstructReduction: liveOe.inductionPlusConstructReduction,
      breakEvenNStarCold: liveOe.breakEvenNStarCold,
      breakEvenNStarTransfer: liveOe.breakEvenNStarTransfer,
      singleRunAdvantage: liveOe.singleRunAdvantage,
      singleRunTransferVerdict: liveOe.singleRunTransferVerdict,
      atN10Advantage: liveOe.atN10Advantage,
      atN10TransferVerdict: liveOe.atN10TransferVerdict,
    },
    oodAbstained: liveOe.oodAbstained,
    oodWastedExplorationReduction: liveOe.oodWastedExplorationReduction,
    gateConditionsPassed: liveOe.conditionsPassed + "/" + liveOe.conditionCount,
    adversarialProbesRejected: liveOe.probesRejected + "/" + liveOe.probeCount,
    scopeBoundary:
      "Live CPU_LIVE evidence on three cryptographically disjoint new environments with zero manually authored domain primitives. Induction uses domain-agnostic trace statistics, not a claim of bias-free induction. Full C_induction + C_construct is charged; N = 1 is NOT_PROMOTED; the unstructured-noise control abstains. This is engineering evidence, not a customer result.",
  };

  const validation = {
    frontier: "INDEPENDENT_REAL_WORLD_VALIDATION",
    question: "Can outside evaluators validate the system on external workloads with economically meaningful outcomes?",
    protocolMilestone: "M618",
    protocol: internal.protocol,
    protocolVerdict: m618.verdict,
    internalReferenceBenchmark: receiptView(internal),
    externalEvaluatorDeclaredBundle: receiptView(external),
    evidenceSeparation: {
      internalReferenceBenchmark: internal.evidenceClass,
      externalEvaluatorDeclared: external.evidenceClass,
      externalCustomerRun: "NOT_INGESTED",
    },
    tamperProbesRejected: m618.tamperProbesRejected,
    tamperProbeCount: m618.tamperProbes.length,
    tamperProbes: m618.tamperProbes.map((p) => ({ probeId: p.probeId, rejected: p.rejected })),
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    externalRealWorldValidationStatus: "PROTOCOL_READY_AWAITING_INDEPENDENT_EXTERNAL_RUN",
    scopeBoundary:
      "The protocol runs blind CPU_LIVE comparisons on evaluator-supplied bundles and prices full cost with the evaluator unit-cost model. Those dollar figures are protocol projections, not customer billing and not measured customer savings.",
  };

  const ledgerLeaves = [
    { leafId: "M583_STRUCTURAL_MEMORY", anchorSha256: m583.m583ManifestSha256 },
    { leafId: "M584_MATERIAL_Z_LEDGER", anchorSha256: m584.m584ManifestSha256 },
    { leafId: "M598_ENDOGENOUS_LEARNER_L2", anchorSha256: m598.m598ManifestSha256 },
    { leafId: "M600_E3_SEALED_LEDGER", anchorSha256: m600.m600ManifestSha256 },
    { leafId: "M618_INTERNAL_REFERENCE_RECEIPT", anchorSha256: internal.externalValidationReceiptSha256 },
    { leafId: "M618_EXTERNAL_DECLARED_RECEIPT", anchorSha256: external.externalValidationReceiptSha256 },
    { leafId: "M618_MANIFEST", anchorSha256: m618.m618ManifestSha256 },
  ].map((leaf) => Object.freeze({ ...leaf, leafSha256: canonicalSha256(leaf) }));

  const ledger = {
    lineage: "M583 -> M584 (Material Z) -> M598 -> M600 (E3) -> M618 (external validation protocol)",
    materialZLedgerHeadSha256: m584.ledger.headSha256,
    materialZHashChainVerified: verifyMaterialZHashChain(m584.ledger) && m584.hashChainVerified,
    materialZMerkleRootSha256: m584.lineage.merkleRootSha256,
    e3MerkleRoot: m600.e3MerkleRoot,
    e3LedgerHeadSha256: m600.ledger.headSha256,
    frontiersLeaves: ledgerLeaves,
    frontiersLedgerRootSha256: canonicalSha256(ledgerLeaves),
    m618ManifestSha256: m618.m618ManifestSha256,
    frontiersSealedLedger: {
      ledgerMilestone: liveLedger.ledgerMilestone,
      lineageChain: liveLedger.lineageChain,
      frontiersMerkleRoot: liveLedger.frontiersMerkleRoot,
      m600E3MerkleRoot: liveLedger.m600E3MerkleRoot,
      leafCount: liveLedger.leafCount,
      verifiedInclusionProofCount: liveLedger.verifiedInclusionProofCount,
      allInclusionProofsVerified: liveLedger.allInclusionProofsVerified,
      hashChainVerified: liveLedger.hashChainVerified,
      allAnchorsMatched: liveLedger.allAnchorsMatched,
      ledgerStatus: liveLedger.ledgerStatus,
      m616ManifestSha256: liveLedger.m616ManifestSha256,
    },
  };

  const honesty = {
    liveExecutionSubstrate: "CPU_LIVE",
    gpuTpu: "NOT_AVAILABLE",
    virtualSilicon: "SIMULATION_ONLY",
    canOverrideCpuGate: false,
    scp4d: "STUB_ONLY",
    physicalChip: "NOT_ESTABLISHED",
    physicalBoard: "needs real board",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    acquisitionGate: "LOCKED (0 of 5)",
    billingWritesEnabled: false,
    sealedAcv2Preserved: true,
    sealedAc2Verdict: "NOT_MET",
    independentRealWorldValidation: "PROTOCOL_READY_AWAITING_INDEPENDENT_EXTERNAL_RUN",
    recursiveMetaLearningL3: liveL3.gateVerdict,
    openEndedPrimitiveInduction: liveOe.gateVerdict,
    n1HonestlyNotPromotedAcrossFrontiers: true,
    honestyFooter: FRONTIERS_HONESTY_FOOTER,
  };

  const summary = {
    frontiers: [
      { frontier: l3.frontier, status: l3.statusOnThisSurface },
      { frontier: openEnded.frontier, status: openEnded.statusOnThisSurface },
      { frontier: validation.frontier, status: validation.externalRealWorldValidationStatus },
    ],
    validationConstructReductionAethelVsCold: internal.constructReductionAethelVsCold,
    validationN1Verdict: internal.aethelArm.n1Verdict,
    validationN10Verdict: internal.aethelArm.n10Verdict,
    validationN1FullCostAdvantage: round6(internal.aethelArm.n1FullCostAdvantage),
    validationN10FullCostAdvantage: round6(internal.aethelArm.n10FullCostAdvantage),
    tamperProbesRejected: m618.tamperProbesRejected,
    l3GateVerdict: liveL3.gateVerdict,
    l3N1Verdict: liveL3.n1Verdict,
    l3N10Verdict: liveL3.n10Verdict,
    l3N10VerdictVsStrongerChainL2: liveL3.l3VsChainL2AtHorizon,
    openEndedGateVerdict: liveOe.gateVerdict,
    openEndedN1Verdict: liveOe.singleRunTransferVerdict,
    openEndedN10Verdict: liveOe.atN10TransferVerdict,
    frontiersMerkleRoot: liveLedger.frontiersMerkleRoot,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    sealedAc2Verdict: "NOT_MET",
  };

  return deepFreeze({ l3, openEnded, validation, ledger, honesty, summary }) as unknown as Record<string, unknown>;
}

let cachedPayload: Record<string, unknown> | null = null;

/** Memoized deterministic payload. Failures are never cached. */
export function buildM619FrontiersPayload(): Record<string, unknown> {
  if (cachedPayload === null) cachedPayload = buildFrontiersPayloadUncached();
  return cachedPayload;
}

export function buildM619FrontiersResponse(section: FrontiersSection): Record<string, unknown> {
  const p = buildM619FrontiersPayload();
  const base: Record<string, unknown> = {
    ok: true,
    contract: M619_CONTRACT,
    milestone: "M619",
    sequence: "M608-M623 Post-L_2 Frontiers",
    liveWiringMilestone: "M623",
    pass: "PASS_3_EXTERNAL_VALIDATION_PROTOCOL_STUDIO_CONVERGENCE_GATE_README",
    prPosition: "Pass 3, PR 2 of 5",
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL",
    readOnly: true,
    section,
    billingWritesEnabled: false,
    sealedAcv2Preserved: true,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  };
  if (section === "full") {
    base.summary = p.summary;
    base.recursiveMetaLearning = p.l3;
    base.openEndedDomainTransfer = p.openEnded;
    base.independentExternalValidation = p.validation;
    base.sealedLedger = p.ledger;
  } else if (section === "summary") {
    base.summary = p.summary;
  } else if (section === "l3") {
    base.recursiveMetaLearning = p.l3;
  } else if (section === "open-ended") {
    base.openEndedDomainTransfer = p.openEnded;
  } else if (section === "validation") {
    base.independentExternalValidation = p.validation;
  } else if (section === "ledger") {
    base.sealedLedger = p.ledger;
  }
  base.honesty = p.honesty;
  base.honestyFooter = FRONTIERS_HONESTY_FOOTER;
  base.wallClockExcludedFromDigest = true;
  return { ...base, payloadSha256: canonicalSha256(base) };
}
