import { NextRequest, NextResponse } from "next/server";
import { canonicalSha256, deepFreeze } from "@/lib/multigen-successor/m563-disjoint-workload-taxonomy";
import {
  ALL_FAMILY_IDS,
  GEN1_FAMILY_IDS,
  GEN2_FAMILY_IDS,
  GEN3_FAMILY_IDS,
  OOD_FAMILY_IDS,
  familySpec,
  type FamilyId,
} from "@/lib/multigen-successor/m563-disjoint-workload-taxonomy";
import { buildM583Manifest, runStructuralMemory, type MemoryArm, type MemoryArmId } from "@/lib/material-z/m583-structural-memory-work-hardening";
import { buildM584Manifest, verifyMaterialZHashChain } from "@/lib/material-z/m584-material-z-sealed-ledger";

/**
 * M603 - Read-only Material Z E3 Generalized Autonomous Intelligence Studio API.
 * Pass 3, PR 1 of 5 in the M593-M607 Material Z E3 Generalized Autonomous Intelligence sequence.
 *
 * GET /api/v1/orchestrator/material-z-e3[?section=summary|transfer|discovery|endogenous|ledger|honesty]
 *
 * Self-contained against origin/main: recomputes every figure from the merged M583 structural-memory
 * (work-hardening) proof, the M563 disjoint workload taxonomy, and the M584 sealed ledger. It imports
 * no Pass 1 (M593-M597) or Pass 2 (M598-M602) module, so it builds and merges alongside them.
 *
 * E3 pillars, each reported with its measured evidence and its honest boundary:
 *   1. Cross-domain transfer of sealed structural memory (CPU_LIVE, disjoint unseen kernel families);
 *   2. Autonomous strategy discovery (CPU_LIVE, verified oracle-exact strategy changes);
 *   3. Endogenous learner L_0 -> L_1 -> L_2 (sealed memory snapshots that change later exploration).
 *
 * Honesty: this is bounded evidence inside one vertical. It does not flip the sealed AC-2 verdict,
 * which stays NOT_MET; sealed ACV-2 is preserved byte-for-byte. CPU_LIVE sole live substrate;
 * GPU/TPU NOT_AVAILABLE; Virtual Silicon SIMULATION_ONLY; 4D-SCP STUB_ONLY; physical chip
 * NOT_ESTABLISHED; customer savings UNMEASURED_UNTIL_CUSTOMER_RUN; acquisition gate LOCKED (0 of 5).
 */

export const dynamic = "force-dynamic";

const RESPONSE_HEADERS = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
} as const;

const MUTATION_HEADERS = {
  ...RESPONSE_HEADERS,
  Allow: "GET",
} as const;

export const M603_CONTRACT = "aethel.material-z-e3.m603-e3-intelligence-api/1" as const;

export const E3_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const E3_SECTIONS = Object.freeze(["summary", "transfer", "discovery", "endogenous", "ledger", "honesty"] as const);
export type E3Section = "full" | (typeof E3_SECTIONS)[number];

const ALLOWED_SECTIONS = new Set<string>(["full", ...E3_SECTIONS]);

type ParsedQuery =
  | { readonly ok: true; readonly section: E3Section }
  | { readonly ok: false; readonly errorCode: "INVALID_QUERY_PARAMETERS_FAIL_CLOSED"; readonly reason: string };

function parseE3Query(searchParams: URLSearchParams): ParsedQuery {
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
  return { ok: true, section: rawSection as E3Section };
}

function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

function kernelsOf(ids: readonly FamilyId[]): readonly string[] {
  const out: string[] = [];
  for (const id of ids) for (const k of familySpec(id).kernelComposition) if (!out.includes(k)) out.push(k);
  return Object.freeze(out);
}

function armOf(arms: readonly MemoryArm[], id: MemoryArmId): MemoryArm {
  const hit = arms.find((a) => a.armId === id);
  if (hit === undefined) throw new Error("M603: missing arm " + id);
  return hit;
}

interface EconomicsRow {
  readonly armId: MemoryArmId;
  readonly guidance: string;
  readonly cConstruct: number;
  readonly ledgerLookupCost: number;
  readonly exploredCandidates: number;
  readonly breakEvenNStar: number | null;
  readonly n1FullCostAdvantage: number;
  readonly n1Verdict: "PROMOTED" | "NOT_PROMOTED";
  readonly n10FullCostAdvantage: number;
  readonly n10Verdict: "PROMOTED" | "NOT_PROMOTED";
}

function economicsRow(a: MemoryArm): EconomicsRow {
  return Object.freeze({
    armId: a.armId,
    guidance: a.memorySnapshot,
    cConstruct: a.arm.cConstruct,
    ledgerLookupCost: a.ledgerLookupCost,
    exploredCandidates: a.exploredCandidates,
    breakEvenNStar: a.aggregate.breakEvenNStar,
    n1FullCostAdvantage: a.aggregate.singleRun.successorAdvantage,
    n1Verdict: a.aggregate.singleRun.verdict,
    n10FullCostAdvantage: a.aggregate.atN10.successorAdvantage,
    n10Verdict: a.aggregate.atN10.verdict,
  });
}

function buildE3PayloadUncached(): Record<string, unknown> {
  const m583 = buildM583Manifest();
  const m584 = buildM584Manifest();
  const run = runStructuralMemory();
  const arms = run.arms;

  const gen1 = armOf(arms, "GEN1_COLD_START");
  const gen2Cold = armOf(arms, "GEN2_COLD_START");
  const gen2S1 = armOf(arms, "GEN2_S1_GUIDED");
  const gen3Cold = armOf(arms, "GEN3_COLD_START");
  const gen3S1 = armOf(arms, "GEN3_S1_GUIDED");
  const gen3S2 = armOf(arms, "GEN3_S2_GUIDED");
  const oodCold = armOf(arms, "OOD_COLD_START");
  const oodS2 = armOf(arms, "OOD_S2_GUIDED");

  const sourceKernels = kernelsOf(GEN1_FAMILY_IDS);
  const heldOutKernels = kernelsOf(GEN2_FAMILY_IDS);
  const heldOutNovelKernels = heldOutKernels.filter((k) => !sourceKernels.includes(k));
  const gen3Kernels = kernelsOf(GEN3_FAMILY_IDS);

  const seedStrategies = new Set<string>();
  for (const c of gen1.constructions) {
    seedStrategies.add(c.incumbentStrategy);
    seedStrategies.add(c.selectedStrategy);
    for (const cand of c.candidates) seedStrategies.add(cand.strategyId);
  }

  const discoveryRows = [...gen2S1.constructions, ...gen3S2.constructions].map((c) =>
    Object.freeze({
      familyId: c.familyId,
      generation: familySpec(c.familyId).generation,
      kernelComposition: familySpec(c.familyId).kernelComposition,
      incumbentStrategy: c.incumbentStrategy,
      selectedStrategy: c.selectedStrategy,
      strategyChanged: c.selectedStrategy !== c.incumbentStrategy,
      selectedStrategyAbsentFromSeedCatalogs: !seedStrategies.has(c.selectedStrategy),
      verifiedHit: c.verifiedHit,
      baselineRetained: c.baselineRetained,
      oracleExact: c.selectedOracleExact,
      exploredCount: c.exploredCount,
      catalogCount: c.catalogCount,
    }),
  );
  const discovered = discoveryRows.filter((r) => r.verifiedHit && r.strategyChanged && r.oracleExact);
  const novelDiscovered = discovered.filter((r) => r.selectedStrategyAbsentFromSeedCatalogs);
  const retainedNonWins = discoveryRows.filter((r) => r.baselineRetained);

  const snapshots = run.snapshots;
  const learnerStages = [
    Object.freeze({
      learner: "L_0" as const,
      state: "COLD_START_NO_SEALED_MEMORY",
      sealedSnapshot: "NONE",
      sealedRecordCount: 0,
      negativePriorCount: 0,
      nonWinCount: 0,
      sealedStoreVerified: true,
      storeSha256: null as string | null,
    }),
    ...snapshots.map((s, i) =>
      Object.freeze({
        learner: ("L_" + String(i + 1)) as "L_1" | "L_2" | "L_3",
        state: "SEALED_STRUCTURAL_MEMORY_" + s.snapshotId,
        sealedSnapshot: s.snapshotId as string,
        sealedRecordCount: s.recordCount,
        negativePriorCount: s.negativePriorCount,
        nonWinCount: s.nonWinCount,
        sealedStoreVerified: s.sealedStoreVerified,
        storeSha256: s.storeSha256 as string | null,
      }),
    ),
  ];

  const gen3ColdExplored = gen3Cold.exploredCandidates;
  const gen3GuidedExplored = gen3S2.exploredCandidates;
  const oodColdExplored = oodCold.exploredCandidates;
  const oodGuidedExplored = oodS2.exploredCandidates;

  const transfer = {
    pillar: "CROSS_DOMAIN_TRANSFER_OF_SEALED_STRUCTURAL_MEMORY",
    substrate: "CPU_LIVE",
    sourceDomain: { generation: "GEN_1_SEED", familyIds: GEN1_FAMILY_IDS, kernelFamilies: sourceKernels },
    heldOutTargetDomain: {
      generation: "GEN_2_UNSEEN_HELD_OUT",
      familyIds: GEN2_FAMILY_IDS,
      kernelFamilies: heldOutKernels,
      kernelFamiliesAbsentFromSource: heldOutNovelKernels,
    },
    deepUnseenTargetDomain: { generation: "GEN_3_DEEP_UNSEEN_COMPOSITIONAL", familyIds: GEN3_FAMILY_IDS, kernelFamilies: gen3Kernels },
    taxonomyDisjoint: m583.taxonomyDisjoint,
    heldOutTransfer: {
      cold: economicsRow(gen2Cold),
      s1Guided: economicsRow(gen2S1),
      constructReductionS1VsCold: round6(1 - gen2S1.arm.cConstruct / gen2Cold.arm.cConstruct),
    },
    deepUnseenTransfer: {
      cold: economicsRow(gen3Cold),
      s1Guided: economicsRow(gen3S1),
      s2Guided: economicsRow(gen3S2),
      constructReductionS1VsCold: round6(1 - gen3S1.arm.cConstruct / gen3Cold.arm.cConstruct),
      constructReductionS2VsCold: round6(1 - gen3S2.arm.cConstruct / gen3Cold.arm.cConstruct),
      exploredCold: gen3ColdExplored,
      exploredS2Guided: gen3GuidedExplored,
    },
    lookupChargedOnEveryGuidedArm: m583.lookupChargedOnEveryGuidedArm,
    constructionCostIncluded: true,
    scopeBoundary:
      "Transfer is measured across disjoint unseen kernel families inside the Compute / Silicon CPU_LIVE taxonomy. Transfer to other verticals or to external customer workloads is NOT_ESTABLISHED.",
    verdict:
      gen3S1.arm.cConstruct < gen3Cold.arm.cConstruct && m583.taxonomyDisjoint
        ? "TRANSFER_OBSERVED_ON_DEEP_UNSEEN_COMPOSITIONAL_FAMILIES"
        : "TRANSFER_NOT_OBSERVED",
  };

  const discovery = {
    pillar: "AUTONOMOUS_STRATEGY_DISCOVERY",
    substrate: "CPU_LIVE",
    rows: discoveryRows,
    verifiedDiscoveredStrategyCount: discovered.length,
    verifiedDiscoveredStrategiesAbsentFromSeedCatalogs: novelDiscovered.length,
    retainedNonWinCount: retainedNonWins.length,
    retainedNonWins: retainedNonWins.map((r) => r.familyId),
    allSelectedOracleExact: discoveryRows.every((r) => r.oracleExact),
    scopeBoundary:
      "Discovery selects among sealed candidate catalogs per family and keeps a candidate only when it is SHA-256 oracle-exact and cheaper than the incumbent. Open-ended invention outside the catalogs is NOT_ESTABLISHED.",
  };

  const endogenous = {
    pillar: "ENDOGENOUS_LEARNER_L0_L1_L2",
    substrate: "CPU_LIVE",
    learnerStages,
    learnerProgression: "L_0 -> L_1 -> L_2",
    memoryAccumulates: m583.memoryAccumulates,
    explorationPolicyShift: {
      deepUnseenExploredL0Cold: gen3ColdExplored,
      deepUnseenExploredL2Guided: gen3GuidedExplored,
      deepUnseenExplorationReduction: gen3ColdExplored === 0 ? 0 : round6(1 - gen3GuidedExplored / gen3ColdExplored),
      oodExploredL0Cold: oodColdExplored,
      oodExploredL2Guided: oodGuidedExplored,
    },
    negativePriorsLearnedByL2: snapshots.length > 1 ? snapshots[1].negativePriorCount : 0,
    scopeBoundary:
      "The learner changes its own exploration through sealed motif, negative, and non-win priors. The candidate catalogs and the construction procedure are fixed; rewriting its own code or search procedure is NOT_ESTABLISHED.",
  };

  const economics = {
    rule: m583.netCostRule,
    deepUnseenCold: economicsRow(gen3Cold),
    deepUnseenS2Guided: economicsRow(gen3S2),
    n1HonestlyNotPromoted: gen3S2.aggregate.singleRun.verdict === "NOT_PROMOTED",
    n10Promoted: gen3S2.aggregate.atN10.verdict === "PROMOTED",
    oodControl: {
      cold: economicsRow(oodCold),
      s2Guided: economicsRow(oodS2),
      allBaselineRetained: m583.oodPreservation.allBaselineRetained,
      nonWinsPreserved: m583.oodPreservation.nonWinsPreserved,
      abstention: "OOD_ABSTENTION_BASELINE_RETAINED",
    },
  };

  const ledger = {
    milestone: m584.milestone,
    manifestSha256: m584.m584ManifestSha256,
    ledgerHeadSha256: m584.ledger.headSha256,
    entryCount: m584.ledger.entries.length,
    ledgerEntryKinds: m584.ledgerEntryKinds,
    hashChainVerified: verifyMaterialZHashChain(m584.ledger) && m584.hashChainVerified,
    merkleRootSha256: m584.lineage.merkleRootSha256,
    leafCount: m584.lineage.leafCount,
    verifiedInclusionProofCount: m584.lineage.verifiedInclusionProofCount,
    allInclusionProofsVerified: m584.lineage.allInclusionProofsVerified,
    canonicalUpstreamRoots: m584.canonicalUpstreamRoots.map((u) => ({
      milestone: u.milestone,
      canonicalPrefix: u.canonicalPrefix,
      prefixMatched: u.prefixMatched,
    })),
    m583ManifestSha256: m583.m583ManifestSha256,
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
    e3EvidenceScope: "BOUNDED_CPU_LIVE_COMPUTE_SILICON_KERNEL_FAMILIES",
    generalizedIntelligenceAcrossVerticals: "NOT_ESTABLISHED",
    materialZScope: "COMPUTATIONAL_MATERIAL_ABSTRACTION_ONLY",
    honestyFooter: E3_HONESTY_FOOTER,
  };

  const summary = {
    pillars: [
      { pillar: transfer.pillar, substrate: "CPU_LIVE", verdict: transfer.verdict },
      {
        pillar: discovery.pillar,
        substrate: "CPU_LIVE",
        verifiedDiscoveredStrategyCount: discovery.verifiedDiscoveredStrategyCount,
        verifiedDiscoveredStrategiesAbsentFromSeedCatalogs: discovery.verifiedDiscoveredStrategiesAbsentFromSeedCatalogs,
      },
      {
        pillar: endogenous.pillar,
        substrate: "CPU_LIVE",
        learnerProgression: endogenous.learnerProgression,
        deepUnseenExplorationReduction: endogenous.explorationPolicyShift.deepUnseenExplorationReduction,
      },
    ],
    deepUnseenConstructReductionS2VsCold: transfer.deepUnseenTransfer.constructReductionS2VsCold,
    n1Verdict: economics.deepUnseenS2Guided.n1Verdict,
    n10Verdict: economics.deepUnseenS2Guided.n10Verdict,
    oodAbstention: economics.oodControl.abstention,
    sealedAc2Verdict: "NOT_MET",
  };

  return deepFreeze({
    transfer,
    discovery,
    endogenous,
    economics,
    ledger,
    honesty,
    summary,
    familyCount: ALL_FAMILY_IDS.length,
    oodFamilyIds: OOD_FAMILY_IDS,
  }) as unknown as Record<string, unknown>;
}

let cachedPayload: Record<string, unknown> | null = null;

/** Memoized deterministic payload. Failures are never cached. */
export function buildM603E3Payload(): Record<string, unknown> {
  if (cachedPayload === null) cachedPayload = buildE3PayloadUncached();
  return cachedPayload;
}

export function buildM603E3Response(section: E3Section): Record<string, unknown> {
  const p = buildM603E3Payload();
  const base: Record<string, unknown> = {
    ok: true,
    contract: M603_CONTRACT,
    milestone: "M603",
    sequence: "M593-M607 Material Z E3 Generalized Autonomous Intelligence",
    pass: "PASS_3_READ_ONLY_API_STUDIO_UI_NAV_CONVERGENCE_GATE",
    prPosition: "Pass 3, PR 1 of 5",
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL",
    readOnly: true,
    section,
    billingWritesEnabled: false,
    sealedAcv2Preserved: true,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  };
  if (section === "full") {
    base.summary = p.summary;
    base.crossDomainTransfer = p.transfer;
    base.strategyDiscovery = p.discovery;
    base.endogenousLearner = p.endogenous;
    base.fullCostEconomics = p.economics;
    base.sealedLedger = p.ledger;
  } else if (section === "summary") {
    base.summary = p.summary;
    base.fullCostEconomics = p.economics;
  } else if (section === "transfer") {
    base.crossDomainTransfer = p.transfer;
  } else if (section === "discovery") {
    base.strategyDiscovery = p.discovery;
  } else if (section === "endogenous") {
    base.endogenousLearner = p.endogenous;
  } else if (section === "ledger") {
    base.sealedLedger = p.ledger;
  }
  base.honesty = p.honesty;
  base.honestyFooter = E3_HONESTY_FOOTER;
  base.wallClockExcludedFromDigest = true;
  return { ...base, payloadSha256: canonicalSha256(base) };
}

/**
 * Read-only M603 Material Z E3 intelligence API.
 * Unknown, duplicate, or invalid query parameters fail closed with HTTP 400.
 * Mutation methods return HTTP 405 with Allow: GET.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const parsed = parseE3Query(request.nextUrl.searchParams);
    if (!parsed.ok) {
      return NextResponse.json(parsed, { status: 400, headers: RESPONSE_HEADERS });
    }
    return NextResponse.json(buildM603E3Response(parsed.section), { status: 200, headers: RESPONSE_HEADERS });
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: "MATERIAL_Z_E3_API_UNAVAILABLE_FAIL_CLOSED" },
      { status: 500, headers: RESPONSE_HEADERS },
    );
  }
}

function mutationNotAllowed(): NextResponse {
  return NextResponse.json(
    { ok: false, errorCode: "METHOD_NOT_ALLOWED_READ_ONLY", allowed: ["GET"] },
    { status: 405, headers: MUTATION_HEADERS },
  );
}

export async function POST(): Promise<NextResponse> {
  return mutationNotAllowed();
}
export async function PUT(): Promise<NextResponse> {
  return mutationNotAllowed();
}
export async function PATCH(): Promise<NextResponse> {
  return mutationNotAllowed();
}
export async function DELETE(): Promise<NextResponse> {
  return mutationNotAllowed();
}
