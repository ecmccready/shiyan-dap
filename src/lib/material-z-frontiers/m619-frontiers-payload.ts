/**
 * M619 - Deterministic Post-L_2 Frontiers payload builder.
 * Pass 3, PR 2 of 5 in the M608-M622 Post-L_2 Frontiers sequence.
 *
 * Lives outside route.ts because Next.js route modules may export only handlers and route config.
 * Self-contained against origin/main plus M618 (same pass). Imports no Pass 1 (M608-M612) or
 * Pass 2 (M613-M617) module.
 *
 * Presents the three post-L_2 frontiers with honest status:
 *   1. Recursive meta-learning L_2 -> L_3: landed evidence on main reaches the endogenous learner
 *      L_2 (M598). Construction of L_3 by L_2, and L_3 improving the process that constructs L_2,
 *      is reported as a frontier, not as a result of this API.
 *   2. Open-ended domain transfer: landed discovery (M596) composes strategies from a fixed
 *      primitive vocabulary. Inducing new structural primitives in genuinely new environments is
 *      reported as a frontier.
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

  const l3 = {
    frontier: "RECURSIVE_META_LEARNING_L2_TO_L3",
    question: "Can L_2 construct L_3, and can L_3 improve the process that constructs L_2?",
    landedLearnerProgression: "L_0 -> L_1 -> L_2",
    landedLearnerMilestone: "M598",
    landedLearnerManifestSha256: m598.m598ManifestSha256,
    sealedMemorySnapshots: snapshots,
    statusOnThisSurface: "FRONTIER_OPEN_LANDED_EVIDENCE_STOPS_AT_L_2",
    l3ConstructedByL2: "NOT_ESTABLISHED_ON_THIS_SURFACE",
    l3ImprovesL2ConstructionProcess: "NOT_ESTABLISHED_ON_THIS_SURFACE",
    accountingRequirement:
      "Any L_3 claim must charge the full meta-construction cost of building L_3 and of any change L_3 makes to the L_2 construction process, and must keep N = 1 honest.",
    scopeBoundary:
      "The landed endogenous learner reaches L_2 on held-out Compute / Silicon families with fail-closed rollback. Recursive construction of L_3 is a frontier and is not claimed by this read-only surface.",
  };

  const openEnded = {
    frontier: "OPEN_ENDED_DOMAIN_TRANSFER_WITHOUT_MANUAL_PRIMITIVES",
    question:
      "Can the same learning architecture operate in genuinely new environments without manually defining structural primitives?",
    landedDiscoveryMilestone: "M596",
    landedDiscoveryBoundary:
      "Landed strategy discovery composes strategies from a fixed, manually defined primitive vocabulary and verifies novelty by canonical signature absence from the seed catalog.",
    statusOnThisSurface: "FRONTIER_OPEN_PRIMITIVES_STILL_MANUALLY_DEFINED",
    primitiveInductionInUnseenEnvironments: "NOT_ESTABLISHED_ON_THIS_SURFACE",
    scopeBoundary:
      "Cross-domain transfer on main uses structural classes defined in advance. Inducing new structural primitives endogenously in genuinely new environments is a frontier and is not claimed by this read-only surface.",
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
    recursiveMetaLearningL3: "NOT_ESTABLISHED_ON_THIS_SURFACE",
    openEndedPrimitiveInduction: "NOT_ESTABLISHED_ON_THIS_SURFACE",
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
