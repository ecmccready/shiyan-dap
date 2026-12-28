import { deepFreeze } from "@/lib/multigen-successor/m563-disjoint-workload-taxonomy";
import { buildM612GateManifest } from "@/lib/material-z-frontiers/m612-frontier-l3-gate";
import { constructL3FromL2 } from "@/lib/material-z-frontiers/m609-l2-constructs-l3-constructor";
import { buildM610Manifest } from "@/lib/material-z-frontiers/m610-l3-improves-l2-construction-process";
import { buildM613Manifest } from "@/lib/material-z-frontiers/m613-unseen-environment-suite";
import { buildM614Manifest } from "@/lib/material-z-frontiers/m614-autonomous-primitive-induction";
import { buildM615Manifest } from "@/lib/material-z-frontiers/m615-open-ended-domain-transfer";
import { buildM616Manifest } from "@/lib/material-z-frontiers/m616-frontiers-sealed-merkle-ledger";
import { buildM617Manifest } from "@/lib/material-z-frontiers/m617-open-ended-transfer-gate";
import { buildM611Manifest } from "@/lib/material-z-frontiers/m611-l3-cost-conservation-and-recursion-bound";

/**
 * M623 - Live wiring of the landed Pass 1 (M608-M612) and Pass 2 (M613-M617) Frontiers evidence
 * into the read-only Frontiers API payload (M619) and the /frontiers Studio card (M620).
 *
 * Pass 3 was built self-contained while Pass 1 and Pass 2 were still in flight, so the surface
 * reported recursive L_3 construction and open-ended primitive induction as
 * NOT_ESTABLISHED_ON_THIS_SURFACE. All three passes are now landed on main. This module recomputes
 * the landed gates live (never hard-coded) and exposes the verified metrics together with the
 * honest caveats:
 *   - L_3 is PROMOTED at N = 10 against the catalog-order L_2_baseline (N*_L3 = 7), but
 *     NOT_PROMOTED at N = 10 against the stronger telemetry-frequency chain L_2 (break-even N = 42);
 *   - N = 1 stays NOT_PROMOTED on every frontier;
 *   - independent external real-world validation stays PROTOCOL_READY_AWAITING_INDEPENDENT_EXTERNAL_RUN
 *     and customer savings stay UNMEASURED_UNTIL_CUSTOMER_RUN.
 */

export const M623_MILESTONE = "M623" as const;
export const M623_CONTRACT = "aethel.material-z-frontiers.m623-frontiers-live-wiring/1" as const;

export interface M623LiveL3 {
  readonly liveWiringMilestone: typeof M623_MILESTONE;
  readonly sourceGateMilestone: "M612";
  readonly substrate: "CPU_LIVE";
  readonly gateVerdict: string;
  readonly l3GateSha256: string;
  readonly m609ManifestSha256: string;
  readonly m610ManifestSha256: string;
  readonly m611ManifestSha256: string;
  readonly constructionVerdict: string;
  readonly improvementVerdict: string;
  readonly selectedMetaConstructorId: string;
  readonly cL3Construct: number;
  readonly selectedSourceOracleExactPct: number;
  readonly rejectedCandidatesPreserved: number;
  readonly baselineLearnerId: string;
  readonly baselineEpisodeTotalCost: number;
  readonly fromL3LearnerId: string;
  readonly fromL3EpisodeTotalCost: number;
  readonly heldOutCostReductionPct: number;
  readonly n1NetGainPct: number;
  readonly n1Verdict: string;
  readonly n10NetGainPct: number;
  readonly n10Verdict: string;
  readonly nStarL3: number | null;
  readonly rollbacks: readonly { readonly candidateId: string; readonly rolledBackTo: string; readonly verdict: string }[];
  readonly rollbacksFailClosed: boolean;
  readonly recursionStopVerdict: string;
  readonly chainL2EpisodeCost: number;
  readonly l3VsChainL2AtHorizon: string;
  readonly nStarL3VsChainL2: number | null;
  readonly overclaimRejected: string;
  readonly cheatRejected: string;
}

export interface M623LiveOpenEnded {
  readonly liveWiringMilestone: typeof M623_MILESTONE;
  readonly sourceGateMilestone: "M617";
  readonly ledgerMilestone: "M616";
  readonly substrate: "CPU_LIVE";
  readonly gateVerdict: string;
  readonly openEndedGateSha256: string;
  readonly m617ManifestSha256: string;
  readonly corePairsDisjoint: string;
  readonly zeroManualPrimitivesVerified: boolean;
  readonly inducedPrimitiveFamilies: readonly string[];
  readonly sourcePromotedCount: number;
  readonly coreOracleExactCount: number;
  readonly coreEnvironmentCount: number;
  readonly oodRejectedSpuriousCount: number;
  readonly oodPromotedCount: number;
  readonly coldAggregateInductionPlusConstruct: number;
  readonly transferAggregateInductionPlusConstruct: number;
  readonly inductionPlusConstructReduction: number;
  readonly breakEvenNStarCold: number | null;
  readonly breakEvenNStarTransfer: number | null;
  readonly singleRunAdvantage: number;
  readonly singleRunTransferVerdict: string;
  readonly atN10Advantage: number;
  readonly atN10TransferVerdict: string;
  readonly oodAbstained: boolean;
  readonly oodWastedExplorationReduction: number;
  readonly conditionsPassed: number;
  readonly conditionCount: number;
  readonly probesRejected: number;
  readonly probeCount: number;
}

export interface M623LiveLedger {
  readonly ledgerMilestone: "M616";
  readonly lineageChain: readonly string[];
  readonly frontiersMerkleRoot: string;
  readonly m600E3MerkleRoot: string;
  readonly leafCount: number;
  readonly verifiedInclusionProofCount: number;
  readonly allInclusionProofsVerified: boolean;
  readonly hashChainVerified: boolean;
  readonly allAnchorsMatched: boolean;
  readonly ledgerStatus: string;
  readonly m616ManifestSha256: string;
}

export interface M623LiveFrontiers {
  readonly l3: M623LiveL3;
  readonly openEnded: M623LiveOpenEnded;
  readonly ledger: M623LiveLedger;
}

let cached: M623LiveFrontiers | null = null;

export function buildM623LiveFrontiers(): M623LiveFrontiers {
  if (cached !== null) return cached;
  const m612 = buildM612GateManifest();
  const m609 = constructL3FromL2().manifest;
  const m610 = buildM610Manifest();
  const m613 = buildM613Manifest();
  const m614 = buildM614Manifest();
  const m615 = buildM615Manifest();
  const m616 = buildM616Manifest();
  const m617 = buildM617Manifest();

  const l3: M623LiveL3 = {
    liveWiringMilestone: M623_MILESTONE,
    sourceGateMilestone: "M612",
    substrate: "CPU_LIVE",
    gateVerdict: m612.verdict,
    l3GateSha256: m612.l3GateSha256,
    m609ManifestSha256: m612.m609ManifestSha256,
    m610ManifestSha256: m612.m610ManifestSha256,
    m611ManifestSha256: m612.m611ManifestSha256,
    constructionVerdict: m609.verdict,
    improvementVerdict: m610.verdict,
    selectedMetaConstructorId: m612.selectedMetaConstructorId,
    cL3Construct: m612.cL3Construct,
    selectedSourceOracleExactPct: m609.selectedSourceOracleExactPct,
    rejectedCandidatesPreserved: m609.rejectedCandidatesPreserved,
    baselineLearnerId: m610.baseline.learnerId,
    baselineEpisodeTotalCost: m610.baseline.episodeTotalCost,
    fromL3LearnerId: m610.fromL3.learnerId,
    fromL3EpisodeTotalCost: m610.fromL3.episodeTotalCost,
    heldOutCostReductionPct: m612.heldOutCostReductionPct,
    n1NetGainPct: m612.n1NetGainPct,
    n1Verdict: m612.n1Verdict,
    n10NetGainPct: m612.n10NetGainPct,
    n10Verdict: m612.n10Verdict,
    nStarL3: m612.nStarL3,
    rollbacks: m610.rollbacks.map((r) => ({ candidateId: r.candidateId, rolledBackTo: r.rolledBackTo, verdict: r.verdict })),
    rollbacksFailClosed: m612.rollbacksFailClosed,
    recursionStopVerdict: m612.recursionStopVerdict,
    chainL2EpisodeCost: m611ChainCost(),
    l3VsChainL2AtHorizon: m612.l3VsChainL2AtHorizon,
    nStarL3VsChainL2: m612.nStarL3VsChainL2,
    overclaimRejected: m612.overclaimRejected,
    cheatRejected: m612.cheatRejected,
  };

  const openEnded: M623LiveOpenEnded = {
    liveWiringMilestone: M623_MILESTONE,
    sourceGateMilestone: "M617",
    ledgerMilestone: "M616",
    substrate: "CPU_LIVE",
    gateVerdict: m617.verdict,
    openEndedGateSha256: m617.openEndedGateSha256,
    m617ManifestSha256: m617.m617ManifestSha256,
    corePairsDisjoint: m613.corePairsDisjointCount + "/" + m613.corePairsTotalCount,
    zeroManualPrimitivesVerified: m613.zeroManualPrimitivesVerified,
    inducedPrimitiveFamilies: [...m615.transferredFamiliesFromEnv1],
    sourcePromotedCount: m617.sourcePromotedCount,
    coreOracleExactCount: m614.coreOracleExactCount,
    coreEnvironmentCount: m614.coreEnvironmentCount,
    oodRejectedSpuriousCount: m614.oodRejectedSpuriousCount,
    oodPromotedCount: m614.oodPromotedCount,
    coldAggregateInductionPlusConstruct: m615.coldAggregate.cInductionPlusConstruct,
    transferAggregateInductionPlusConstruct: m615.transferAggregate.cInductionPlusConstruct,
    inductionPlusConstructReduction: m617.inductionPlusConstructReduction,
    breakEvenNStarCold: m617.breakEvenNStarCold,
    breakEvenNStarTransfer: m617.breakEvenNStarTransfer,
    singleRunAdvantage: m615.transferAggregate.singleRun.successorAdvantage,
    singleRunTransferVerdict: m617.singleRunTransferVerdict,
    atN10Advantage: m615.transferAggregate.atN10.successorAdvantage,
    atN10TransferVerdict: m617.atN10TransferVerdict,
    oodAbstained: m617.oodAbstained,
    oodWastedExplorationReduction: m615.oodWastedExplorationReduction,
    conditionsPassed: m617.conditionsPassed,
    conditionCount: m617.conditionCount,
    probesRejected: m617.probesRejected,
    probeCount: m617.probeCount,
  };

  const ledger: M623LiveLedger = {
    ledgerMilestone: "M616",
    lineageChain: [...m616.lineageChain],
    frontiersMerkleRoot: m616.frontiersMerkleRoot,
    m600E3MerkleRoot: m616.m600E3MerkleRoot,
    leafCount: m616.lineage.leafCount,
    verifiedInclusionProofCount: m616.lineage.verifiedInclusionProofCount,
    allInclusionProofsVerified: m616.lineage.allInclusionProofsVerified,
    hashChainVerified: m616.hashChainVerified,
    allAnchorsMatched: m616.allAnchorsMatched,
    ledgerStatus: m616.ledgerStatus,
    m616ManifestSha256: m616.m616ManifestSha256,
  };

  cached = deepFreeze({ l3, openEnded, ledger });
  return cached;
}


function m611ChainCost(): number {
  return buildM611Manifest().chainL2EpisodeCost;
}
