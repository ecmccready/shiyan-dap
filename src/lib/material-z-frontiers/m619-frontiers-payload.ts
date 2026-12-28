/**
 * M619 - Deterministic Post-L_2 Frontiers payload builder.
 * Pass 3, PR 2 of 5 in the M608-M622 Post-L_2 Frontiers sequence.
 *
 * Lives outside route.ts because Next.js route modules may export only handlers and route config.
 * Recomputes live verified evidence from the merged M608-M618 modules:
 *   - M608-M612 recursive meta-learning (L_2 constructs L_3; L_3 improves L_2 construction)
 *   - M613-M617 open-ended primitive induction, transfer, and the sealed Merkle ledger
 *   - M618 independent external validation protocol kit
 *
 * Presents the three post-L_2 frontiers with honest status:
 *   1. Recursive meta-learning L_2 -> L_3: M612 FRONTIER_L3_RECURSIVE_META_VERIFIED, with full
 *      meta-construction cost, N = 1 NOT_PROMOTED, recursion stopped at L_4, and the honest
 *      non-win of L_3 versus the stronger chain L_2 at N = 10.
 *   2. Open-ended domain transfer: M617 FRONTIER_OPEN_ENDED_TRANSFER_VERIFIED, with induced
 *      primitives, transfer metrics, OOD abstention, and the M616 sealed Merkle ledger.
 *   3. Independent real-world validation: the M618 protocol is ready; no independent external
 *      customer run has been ingested, so customer savings stay UNMEASURED_UNTIL_CUSTOMER_RUN.
 */

import { canonicalSha256, deepFreeze } from "@/lib/multigen-successor/m563-disjoint-workload-taxonomy";
import { buildM583Manifest, runStructuralMemory } from "@/lib/material-z/m583-structural-memory-work-hardening";
import { buildM584Manifest, verifyMaterialZHashChain } from "@/lib/material-z/m584-material-z-sealed-ledger";
import { buildM598Manifest } from "@/lib/material-z-e3/m598-endogenous-learning-architecture";
import { buildM600Manifest } from "@/lib/material-z-e3/m600-e3-sealed-merkle-ledger";
import { buildM608ContractManifest } from "@/lib/material-z-frontiers/m608-frontier-l3-contract";
import { constructL3FromL2 } from "@/lib/material-z-frontiers/m609-l2-constructs-l3-constructor";
import { buildM610Manifest } from "@/lib/material-z-frontiers/m610-l3-improves-l2-construction-process";
import { buildM611Manifest } from "@/lib/material-z-frontiers/m611-l3-cost-conservation-and-recursion-bound";
import { buildM612GateManifest } from "@/lib/material-z-frontiers/m612-frontier-l3-gate";
import { buildM613Manifest } from "@/lib/material-z-frontiers/m613-unseen-environment-suite";
import { buildM614Manifest } from "@/lib/material-z-frontiers/m614-autonomous-primitive-induction";
import { buildM615Manifest } from "@/lib/material-z-frontiers/m615-open-ended-domain-transfer";
import { buildM616Manifest } from "@/lib/material-z-frontiers/m616-frontiers-sealed-merkle-ledger";
import { buildM617Manifest } from "@/lib/material-z-frontiers/m617-open-ended-transfer-gate";
import {
  buildM618Manifest,
  FRONTIERS_HONESTY_FOOTER,
  type ExternalValidationReceipt,
} from "@/lib/material-z-frontiers/m618-independent-external-validation-kit";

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
  const m608 = buildM608ContractManifest();
  const m609 = constructL3FromL2().manifest;
  const m610 = buildM610Manifest();
  const m611 = buildM611Manifest();
  const m612 = buildM612GateManifest();
  const m613 = buildM613Manifest();
  const m614 = buildM614Manifest();
  const m615 = buildM615Manifest();
  const m616 = buildM616Manifest();
  const m617 = buildM617Manifest();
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

  const l3 = {
    frontier: "RECURSIVE_META_LEARNING_L2_TO_L3",
    question: "Can L_2 construct L_3, and can L_3 improve the process that constructs L_2?",
    landedLearnerProgression: "L_0 -> L_1 -> L_2 -> L_3",
    landedLearnerMilestone: "M612",
    landedLearnerManifestSha256: m598.m598ManifestSha256,
    sealedMemorySnapshots: snapshots,
    statusOnThisSurface: m612.verdict,
    l3ConstructedByL2: m609.verdict,
    l3ImprovesL2ConstructionProcess: m610.verdict,
    m608ManifestSha256: m608.m608ManifestSha256,
    m609ManifestSha256: m609.m609ManifestSha256,
    m610ManifestSha256: m610.m610ManifestSha256,
    m611ManifestSha256: m611.m611ManifestSha256,
    l3GateSha256: m612.l3GateSha256,
    overclaimRejected: m612.overclaimRejected,
    selectedMetaConstructorId: m609.selectedMetaConstructorId,
    selectedSourceOracleExactPct: m609.selectedSourceOracleExactPct,
    rejectedCandidatesPreserved: m609.rejectedCandidatesPreserved,
    cL3Construct: m609.cL3Construct,
    constructionBreakdown: m609.breakdown,
    breakdownConserved: m609.breakdownConserved,
    heldOutCostReductionPct: m610.heldOutCostReductionPct,
    n1Verdict: m610.n1.verdict,
    n1NetGainPct: m610.n1.netGainPct,
    n10Verdict: m610.n10.verdict,
    n10NetGainPct: m610.n10.netGainPct,
    nStarL3: m610.nStarL3,
    rollbacksFailClosed: m610.rollbacksFailClosed,
    recursionStopVerdict: m611.recursionStopVerdict,
    recursionStoppedAt: m611.recursionStoppedAt,
    conservationAllStages: m611.conservationAllStages,
    cheatRejected: m612.cheatRejected,
    l3VsChainL2AtHorizon: m611.l3VsChainL2AtHorizon,
    nStarL3VsChainL2: m611.nStarL3VsChainL2,
    accountingRequirement:
      "Any L_3 claim must charge the full meta-construction cost of building L_3 and of any change L_3 makes to the L_2 construction process, and must keep N = 1 honest.",
    scopeBoundary:
      "L_2 constructs L_3 and L_3 improves catalog-order L_2 construction on held-out unseen distributions under full C_L3_construct accounting. N = 1 stays NOT_PROMOTED. Recursion stops honestly at L_4. Against the stronger chain L_2, L_3 is NOT_PROMOTED at N = 10. This is controlled CPU_LIVE engineering evidence, not a customer result.",
  };

  const openEnded = {
    frontier: "OPEN_ENDED_DOMAIN_TRANSFER_WITHOUT_MANUAL_PRIMITIVES",
    question:
      "Can the same learning architecture operate in genuinely new environments without manually defining structural primitives?",
    landedDiscoveryMilestone: "M617",
    landedDiscoveryBoundary:
      "M613 supplies unseen environments with raw traces and independent oracles and zero manually authored primitives. M614 induces structural primitives from those traces. M615 transfers the induced families to unseen target environments under full induction-plus-construction accounting.",
    statusOnThisSurface: m617.verdict,
    primitiveInductionInUnseenEnvironments: m614.inductionStatus,
    m613ManifestSha256: m613.m613ManifestSha256,
    m614ManifestSha256: m614.m614ManifestSha256,
    m615ManifestSha256: m615.m615ManifestSha256,
    m616ManifestSha256: m616.m616ManifestSha256,
    m617ManifestSha256: m617.m617ManifestSha256,
    frontiersMerkleRoot: m616.frontiersMerkleRoot,
    openEndedGateSha256: m617.openEndedGateSha256,
    suiteStatus: m613.suiteStatus,
    corePairsDisjoint: String(m613.corePairsDisjointCount) + "/" + String(m613.corePairsTotalCount),
    zeroManualPrimitivesVerified: m613.zeroManualPrimitivesVerified,
    sourcePromotedFamilies: m614.sourcePromotedFamilies,
    sourcePromotedCount: m614.sourcePromotedCount,
    oodVerdict: m614.oodVerdict,
    oodRejectedSpuriousCount: m614.oodRejectedSpuriousCount,
    inductiveBiasNote: m614.inductiveBiasNote,
    inductionPlusConstructReduction: m615.inductionPlusConstructReduction,
    breakEvenNStarTransfer: m615.breakEvenNStarTransfer,
    breakEvenNStarCold: m615.breakEvenNStarCold,
    singleRunTransferVerdict: m615.singleRunTransferVerdict,
    atN10TransferVerdict: m615.atN10TransferVerdict,
    oodAbstained: m615.oodAbstained,
    oodWastedExplorationReduction: m615.oodWastedExplorationReduction,
    probesRejected: m617.probesRejected,
    probeCount: m617.probeCount,
    scopeBoundary:
      "Primitive induction uses domain-agnostic trace statistics, not environment-authored catalogs, and is not a claim of bias-free induction. The unstructured-noise OOD control stays NOT_PROMOTED and transfer abstains. This is controlled CPU_LIVE engineering evidence, not a customer result.",
  };

  const validation = {
    frontier: "INDEPENDENT_REAL_WORLD_VALIDATION",
    question: "Can outside evaluators validate the system on external workloads with economically meaningful outcomes?",
    protocolMilestone: "M618",
    protocol: internal.protocol,
    protocolVerdict: m618.verdict,
    m618ManifestSha256: m618.m618ManifestSha256,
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
    { leafId: "M608_FRONTIER_L3_CONTRACT", anchorSha256: m608.m608ManifestSha256 },
    { leafId: "M609_L2_CONSTRUCTS_L3", anchorSha256: m609.m609ManifestSha256 },
    { leafId: "M610_L3_IMPROVES_L2_CONSTRUCTION", anchorSha256: m610.m610ManifestSha256 },
    { leafId: "M611_L3_COST_CONSERVATION", anchorSha256: m611.m611ManifestSha256 },
    { leafId: "M612_FRONTIER_L3_GATE", anchorSha256: m612.l3GateSha256 },
    { leafId: "M613_UNSEEN_ENVIRONMENT_SUITE", anchorSha256: m613.m613ManifestSha256 },
    { leafId: "M614_AUTONOMOUS_PRIMITIVE_INDUCTION", anchorSha256: m614.m614ManifestSha256 },
    { leafId: "M615_OPEN_ENDED_DOMAIN_TRANSFER", anchorSha256: m615.m615ManifestSha256 },
    { leafId: "M616_FRONTIERS_SEALED_MERKLE_LEDGER", anchorSha256: m616.m616ManifestSha256 },
    { leafId: "M616_FRONTIERS_MERKLE_ROOT", anchorSha256: m616.frontiersMerkleRoot },
    { leafId: "M617_OPEN_ENDED_TRANSFER_GATE", anchorSha256: m617.openEndedGateSha256 },
    { leafId: "M618_INTERNAL_REFERENCE_RECEIPT", anchorSha256: internal.externalValidationReceiptSha256 },
    { leafId: "M618_EXTERNAL_DECLARED_RECEIPT", anchorSha256: external.externalValidationReceiptSha256 },
    { leafId: "M618_MANIFEST", anchorSha256: m618.m618ManifestSha256 },
  ].map((leaf) => Object.freeze({ ...leaf, leafSha256: canonicalSha256(leaf) }));

  const ledger = {
    lineage:
      "M583 -> M584 (Material Z) -> M598 -> M600 (E3) -> M608-M612 (L_3) -> M613-M617 (open-ended transfer) -> M616 (sealed Merkle ledger) -> M618 (external validation protocol)",
    materialZLedgerHeadSha256: m584.ledger.headSha256,
    materialZHashChainVerified: verifyMaterialZHashChain(m584.ledger) && m584.hashChainVerified,
    materialZMerkleRootSha256: m584.lineage.merkleRootSha256,
    e3MerkleRoot: m600.e3MerkleRoot,
    e3LedgerHeadSha256: m600.ledger.headSha256,
    l3GateSha256: m612.l3GateSha256,
    frontiersMerkleRoot: m616.frontiersMerkleRoot,
    m616ManifestSha256: m616.m616ManifestSha256,
    m616HashChainVerified: m616.hashChainVerified,
    m616LedgerHeadSha256: m616.ledger.headSha256,
    m616InclusionProofsVerified: m616.lineage.allInclusionProofsVerified,
    openEndedGateSha256: m617.openEndedGateSha256,
    m617ManifestSha256: m617.m617ManifestSha256,
    frontiersLeaves: ledgerLeaves,
    frontiersLedgerRootSha256: canonicalSha256(ledgerLeaves),
    m618ManifestSha256: m618.m618ManifestSha256,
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
    autoBillingAllowed: false,
    autoMergeAllowed: false,
    sealedAcv2Preserved: true,
    sealedAc2Verdict: "NOT_MET",
    independentRealWorldValidation: "PROTOCOL_READY_AWAITING_INDEPENDENT_EXTERNAL_RUN",
    recursiveMetaLearningL3: m612.verdict,
    openEndedPrimitiveInduction: m617.verdict,
    honestyFooter: FRONTIERS_HONESTY_FOOTER,
  };

  const summary = {
    frontiers: [
      { frontier: l3.frontier, status: l3.statusOnThisSurface },
      { frontier: openEnded.frontier, status: openEnded.statusOnThisSurface },
      { frontier: validation.frontier, status: validation.externalRealWorldValidationStatus },
    ],
    l3GateSha256: m612.l3GateSha256,
    l3N1Verdict: m610.n1.verdict,
    l3N10Verdict: m610.n10.verdict,
    l3NStar: m610.nStarL3,
    l3VsChainL2AtHorizon: m611.l3VsChainL2AtHorizon,
    openEndedGateSha256: m617.openEndedGateSha256,
    frontiersMerkleRoot: m616.frontiersMerkleRoot,
    transferN1Verdict: m615.singleRunTransferVerdict,
    transferN10Verdict: m615.atN10TransferVerdict,
    transferNStar: m615.breakEvenNStarTransfer,
    oodAbstained: m615.oodAbstained,
    validationConstructReductionAethelVsCold: internal.constructReductionAethelVsCold,
    validationN1Verdict: internal.aethelArm.n1Verdict,
    validationN10Verdict: internal.aethelArm.n10Verdict,
    validationN1FullCostAdvantage: round6(internal.aethelArm.n1FullCostAdvantage),
    validationN10FullCostAdvantage: round6(internal.aethelArm.n10FullCostAdvantage),
    tamperProbesRejected: m618.tamperProbesRejected,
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
    sequence: "M608-M622 Post-L_2 Frontiers",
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
