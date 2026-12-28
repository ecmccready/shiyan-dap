/**
 * M595 - Cross-domain transfer of sealed Material Z structural memory on CPU_LIVE
 * (Pass 1, PR 3 of 5, M593-M607 Material Z E3 Generalized Autonomous Intelligence).
 *
 * E3_1 evidence: learning sealed on the Compute/Silicon source domain (DOMAIN_A) is transferred to
 * three fundamentally different target domains (graph routing, event governance, spatiotemporal
 * planning) and to an irreducible OOD control.
 *
 *   1. Source learning: Domain A is constructed cold on CPU_LIVE. Every explored seed candidate is
 *      checked against the independent SHA-256 oracle. Verified wins and losses are sealed as
 *      structural motif priors (domain-agnostic primitives) in a hash-chained Material Z memory.
 *   2. Transfer: each target is constructed twice on CPU_LIVE:
 *        COLD_START          - explores the whole seed catalog in catalog order,
 *        Z_MEMORY_TRANSFER   - pays a metered, re-verified lookup of the sealed Domain A memory,
 *                              ranks candidates by transferred structural priors, prunes candidates
 *                              carrying only negatively sealed structure, and explores the top K.
 *   3. Accounting: C_construct charges the incumbent baseline, every explored candidate execution,
 *      every oracle check, synthesis and the sealed-memory lookup. Net accounting uses
 *        C_total(N) = C_construct / N + C_exec(successor),
 *      reports N = 1 and N = 10 Successor Advantage and the exact break-even N*.
 *   4. OOD control: the irreducible keyed permutation has no cheaper exact strategy; transfer must
 *      abstain (baseline retained, NOT_PROMOTED) while negative priors cut wasted exploration.
 *
 * Honesty: CPU_LIVE sole live substrate; Virtual Silicon SIMULATION_ONLY; physical chip
 * NOT_ESTABLISHED; customer savings UNMEASURED_UNTIL_CUSTOMER_RUN; physical board "needs real board".
 */
import {
  E3_HONESTY,
  E3_HONESTY_FOOTER,
  E3_SEQUENCE,
  addCosts,
  canonicalSha256,
  costOfOverhead,
  deepFreeze,
  exactBreakEvenNStar,
  fiveTermResidual,
  horizonAt,
  isRecord,
  round12,
  sha256Hex,
  sumCosts,
  type ClaimDecision,
  type E3HonestyBlock,
  type FiveTermCost,
  type HorizonRow,
  type PromotionVerdict,
} from "./m593-e3-intelligence-contract";
import {
  OOD_DOMAIN_ID,
  TARGET_DOMAIN_IDS,
  buildM594Manifest,
  domainWorkload,
  evaluateStrategy,
  verifyM594Manifest,
  type DomainId,
  type PrimitiveId,
  type SeedStrategy,
} from "./m594-cross-domain-disjoint-suite";

export const M595_CONTRACT = "aethel.material-z-e3.m595-cross-domain-memory-transfer/1" as const;
export const M595_MILESTONE = "M595" as const;
export const M595_PASS = "PASS_1_CROSS_DOMAIN_TRANSFER_AND_AUTONOMOUS_STRATEGY_DISCOVERY_CPU_LIVE" as const;
export const M595_PR_POSITION = "Pass 1, PR 3 of 5" as const;
export const M595_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z-e3/m595-cross-domain-memory-transfer.ts",
  "scripts/check-m595-cross-domain-memory-transfer.ts",
]);

export const TRANSFER_EXPLORE_K = 2 as const;
export const SYNTHESIS_COST_PER_CANDIDATE = 8 as const;

export type TransferMode = "COLD_START" | "Z_MEMORY_TRANSFER";

export type CandidateStatus =
  | "VERIFIED_APPLIED"
  | "VERIFIED_NOT_SELECTED"
  | "REJECTED_NOT_CHEAPER"
  | "REJECTED_NOT_EXACT"
  | "SKIPPED_BY_TRANSFERRED_PRIOR"
  | "PRUNED_BY_NEGATIVE_PRIOR";

export interface TransferCandidateRecord {
  readonly domain: DomainId;
  readonly strategyId: string;
  readonly primitives: readonly PrimitiveId[];
  readonly signatureSha256: string;
  readonly rankScore: number;
  readonly explored: boolean;
  readonly status: CandidateStatus;
  readonly outputSha256: string;
  readonly oracleSha256: string;
  readonly oracleExact: boolean;
  readonly executionCost: FiveTermCost;
  readonly recordSha256: string;
}

// ---------------------------------------------------------------------------------------------
// Sealed Material Z structural memory learned on the source domain
// ---------------------------------------------------------------------------------------------

export type StructuralClass = "STRUCTURED_REUSE" | "UNSTRUCTURED_OR_LOSSY";

/**
 * Domain-agnostic structural classes. Material Z memory stores evidence per primitive; transfer to a
 * different domain scores a candidate by the structural class of its primitives, so structure learned
 * on matrix kernels (locality blocking, fused passes) informs graph, event and planning domains.
 */
export const STRUCTURAL_CLASS_OF: Readonly<Record<PrimitiveId, StructuralClass>> = Object.freeze({
  LOCALITY_BLOCKING: "STRUCTURED_REUSE",
  INCREMENTAL_REUSE: "STRUCTURED_REUSE",
  ORDERED_FRONTIER: "STRUCTURED_REUSE",
  PRIORITY_STRUCTURE: "STRUCTURED_REUSE",
  FUSED_PASS: "STRUCTURED_REUSE",
  NAIVE_SCAN: "UNSTRUCTURED_OR_LOSSY",
  STRIDED_ACCESS: "UNSTRUCTURED_OR_LOSSY",
  REDUNDANT_RECOMPUTE: "UNSTRUCTURED_OR_LOSSY",
  FULL_RELAXATION: "UNSTRUCTURED_OR_LOSSY",
  APPROXIMATE_TRUNCATION: "UNSTRUCTURED_OR_LOSSY",
});

export interface StructuralPrior {
  readonly primitive: PrimitiveId;
  readonly structuralClass: StructuralClass;
  readonly wins: number;
  readonly losses: number;
}

export interface StructuralClassPrior {
  readonly structuralClass: StructuralClass;
  readonly wins: number;
  readonly losses: number;
}

export interface SealedStructuralMemory {
  readonly memoryId: "MZ_E3_SOURCE_MEMORY_DOMAIN_A";
  readonly sourceDomain: "DOMAIN_A_COMPUTE_SILICON";
  readonly priors: readonly StructuralPrior[];
  readonly classPriors: readonly StructuralClassPrior[];
  readonly sourceConstructionSha256: string;
  readonly recordCount: number;
  readonly chainHeadSha256: string;
  readonly memorySha256: string;
}

export const MEMORY_GENESIS_SHA256 = sha256Hex("m595-material-z-e3-structural-memory-genesis");

function sealMemory(priors: readonly StructuralPrior[], classPriors: readonly StructuralClassPrior[], sourceConstructionSha256: string): SealedStructuralMemory {
  let prev = MEMORY_GENESIS_SHA256;
  priors.forEach((p, i) => {
    prev = sha256Hex(i + ":STRUCTURAL_PRIOR:" + canonicalSha256(p) + ":" + prev);
  });
  classPriors.forEach((p, i) => {
    prev = sha256Hex(i + ":STRUCTURAL_CLASS_PRIOR:" + canonicalSha256(p) + ":" + prev);
  });
  const body = {
    memoryId: "MZ_E3_SOURCE_MEMORY_DOMAIN_A" as const,
    sourceDomain: "DOMAIN_A_COMPUTE_SILICON" as const,
    priors: Object.freeze([...priors]),
    classPriors: Object.freeze([...classPriors]),
    sourceConstructionSha256,
    recordCount: priors.length,
    chainHeadSha256: prev,
  };
  return deepFreeze({ ...body, memorySha256: canonicalSha256(body) });
}

export function verifySealedMemory(mem: SealedStructuralMemory): boolean {
  const { memorySha256, ...body } = mem;
  if (canonicalSha256(body) !== memorySha256) return false;
  let prev = MEMORY_GENESIS_SHA256;
  mem.priors.forEach((p, i) => {
    prev = sha256Hex(i + ":STRUCTURAL_PRIOR:" + canonicalSha256(p) + ":" + prev);
  });
  mem.classPriors.forEach((p, i) => {
    prev = sha256Hex(i + ":STRUCTURAL_CLASS_PRIOR:" + canonicalSha256(p) + ":" + prev);
  });
  return prev === mem.chainHeadSha256 && mem.recordCount === mem.priors.length;
}

export interface MemoryLookup {
  readonly cost: FiveTermCost;
  readonly verified: boolean;
  readonly recordsRead: number;
}

/** Metered lookup: re-verifies the sealed memory seal and hash chain, and charges every record read. */
export function meterMemoryLookup(mem: SealedStructuralMemory | null): MemoryLookup {
  if (mem === null) return { cost: costOfOverhead(0), verified: true, recordsRead: 0 };
  const verified = verifySealedMemory(mem);
  const chars = JSON.stringify({ priors: mem.priors, classPriors: mem.classPriors }).length;
  return {
    cost: Object.freeze({ compute: mem.recordCount, memory: mem.recordCount, network: 0, coordination: 1, overhead: chars, total: mem.recordCount * 2 + 1 + chars }),
    verified,
    recordsRead: mem.recordCount + mem.classPriors.length,
  };
}

// ---------------------------------------------------------------------------------------------
// Construction
// ---------------------------------------------------------------------------------------------

export interface ConstructionRecord {
  readonly domain: DomainId;
  readonly mode: TransferMode;
  readonly memorySha256: string | null;
  readonly baselineStrategyId: string;
  readonly selectedStrategyId: string;
  readonly baselineExecutionCost: FiveTermCost;
  readonly selectedExecutionCost: FiveTermCost;
  readonly oracleSha256: string;
  readonly baselineOracleExact: boolean;
  readonly selectedOracleExact: boolean;
  readonly constructionCost: FiveTermCost;
  readonly constructionBreakdown: {
    readonly incumbentBaseline: number;
    readonly exploration: number;
    readonly oracleChecks: number;
    readonly synthesis: number;
    readonly memoryLookup: number;
    readonly hiddenOverhead: 0;
  };
  readonly breakdownConserved: boolean;
  readonly fiveTermResidual: number;
  readonly lookupChargedWhenTransferred: boolean;
  readonly candidates: readonly TransferCandidateRecord[];
  readonly catalogCount: number;
  readonly exploredCount: number;
  readonly wastedExplorationCost: number;
  readonly baselineRetained: boolean;
  readonly recordSha256: string;
}

function priorScore(classes: readonly StructuralClassPrior[], prims: readonly PrimitiveId[], catalogIndex: number): number {
  let score = -catalogIndex;
  for (const p of prims) {
    const hit = classes.find((h) => h.structuralClass === STRUCTURAL_CLASS_OF[p]);
    if (hit !== undefined) score += 100 * hit.wins - 50 * hit.losses;
  }
  return score;
}

function carriesNegativeClass(classes: readonly StructuralClassPrior[], prims: readonly PrimitiveId[]): boolean {
  return prims.some((p) => {
    const hit = classes.find((h) => h.structuralClass === STRUCTURAL_CLASS_OF[p]);
    return hit !== undefined && hit.losses > 0 && hit.wins === 0;
  });
}

export function constructDomain(domain: DomainId, mode: TransferMode, memory: SealedStructuralMemory | null): ConstructionRecord {
  const w = domainWorkload(domain);
  const base = evaluateStrategy(domain, w.baselineStrategyId);
  if (!base.oracleExact) throw new Error("M595: baseline not oracle-exact for " + domain);
  const transferred = mode === "Z_MEMORY_TRANSFER";
  if (transferred && memory === null) throw new Error("M595: transfer mode requires sealed memory");
  const lookup = meterMemoryLookup(transferred ? memory : null);
  if (!lookup.verified) throw new Error("M595: sealed memory failed verification");
  const priors = transferred && memory !== null ? memory.classPriors : [];

  const ranked = w.seedCatalog.map((s: SeedStrategy) => ({ s, score: transferred ? priorScore(priors, s.ast.pipeline, s.catalogIndex) : -s.catalogIndex }));
  ranked.sort((a, b) => b.score - a.score || a.s.catalogIndex - b.s.catalogIndex);

  const pruned = new Set<string>();
  if (transferred) {
    for (const item of ranked) {
      if (carriesNegativeClass(priors, item.s.ast.pipeline)) pruned.add(item.s.strategyId);
    }
  }
  const eligible = ranked.filter((r) => !pruned.has(r.s.strategyId));
  const explore = new Set<string>(transferred ? eligible.slice(0, TRANSFER_EXPLORE_K).map((r) => r.s.strategyId) : ranked.map((r) => r.s.strategyId));

  let explorationCosts: FiveTermCost[] = [base.executionCost];
  let oracleCosts: FiveTermCost[] = [base.oracleCost];
  let synthesis = 0;
  const candidates: TransferCandidateRecord[] = [];
  for (const item of ranked) {
    const s = item.s;
    if (!explore.has(s.strategyId)) {
      const body = {
        domain, strategyId: s.strategyId, primitives: s.ast.pipeline, signatureSha256: s.signatureSha256, rankScore: item.score,
        explored: false, status: (pruned.has(s.strategyId) ? "PRUNED_BY_NEGATIVE_PRIOR" : "SKIPPED_BY_TRANSFERRED_PRIOR") as CandidateStatus,
        outputSha256: "", oracleSha256: base.oracleSha256, oracleExact: false, executionCost: costOfOverhead(0),
      };
      candidates.push(deepFreeze({ ...body, recordSha256: canonicalSha256(body) }));
      continue;
    }
    synthesis += SYNTHESIS_COST_PER_CANDIDATE + s.strategyId.length;
    const e = evaluateStrategy(domain, s.strategyId);
    explorationCosts = [...explorationCosts, e.executionCost];
    oracleCosts = [...oracleCosts, e.oracleCost];
    const status: CandidateStatus = !e.oracleExact ? "REJECTED_NOT_EXACT" : e.executionCost.total < base.executionCost.total ? "VERIFIED_NOT_SELECTED" : "REJECTED_NOT_CHEAPER";
    const body = {
      domain, strategyId: s.strategyId, primitives: s.ast.pipeline, signatureSha256: s.signatureSha256, rankScore: item.score,
      explored: true, status, outputSha256: e.outputSha256, oracleSha256: e.oracleSha256, oracleExact: e.oracleExact, executionCost: e.executionCost,
    };
    candidates.push(deepFreeze({ ...body, recordSha256: canonicalSha256(body) }));
  }

  let selected = w.baselineStrategyId;
  let selectedCost = base.executionCost;
  for (const c of candidates) {
    if (c.status === "VERIFIED_NOT_SELECTED" && c.executionCost.total < selectedCost.total) {
      selected = c.strategyId;
      selectedCost = c.executionCost;
    }
  }
  const sealedCandidates = candidates.map((c) => {
    if (c.strategyId !== selected || c.status !== "VERIFIED_NOT_SELECTED") return c;
    const { recordSha256, ...rest } = c;
    void recordSha256;
    const body = { ...rest, status: "VERIFIED_APPLIED" as const };
    return deepFreeze({ ...body, recordSha256: canonicalSha256(body) });
  });
  // Re-execute the selected strategy live and re-check it against the independent oracle.
  const selectedEval = evaluateStrategy(domain, selected);
  const exploration = sumCosts(explorationCosts);
  const oracleChecks = sumCosts(oracleCosts);
  const constructionCost = addCosts(addCosts(exploration, oracleChecks), addCosts(lookup.cost, costOfOverhead(synthesis)));
  const breakdown = {
    incumbentBaseline: base.executionCost.total + base.oracleCost.total,
    exploration: exploration.total - base.executionCost.total,
    oracleChecks: oracleChecks.total - base.oracleCost.total,
    synthesis,
    memoryLookup: lookup.cost.total,
    hiddenOverhead: 0 as const,
  };
  const breakdownSum = breakdown.incumbentBaseline + breakdown.exploration + breakdown.oracleChecks + breakdown.synthesis + breakdown.memoryLookup;
  const wasted = sealedCandidates
    .filter((c) => c.explored && c.strategyId !== selected)
    .reduce((acc, c) => acc + c.executionCost.total, 0);
  const body = {
    domain,
    mode,
    memorySha256: transferred && memory !== null ? memory.memorySha256 : null,
    baselineStrategyId: w.baselineStrategyId,
    selectedStrategyId: selected,
    baselineExecutionCost: base.executionCost,
    selectedExecutionCost: selectedEval.executionCost,
    oracleSha256: base.oracleSha256,
    baselineOracleExact: base.oracleExact,
    selectedOracleExact: selectedEval.oracleExact && selectedEval.outputSha256 === base.oracleSha256,
    constructionCost,
    constructionBreakdown: Object.freeze(breakdown),
    breakdownConserved: breakdownSum === constructionCost.total,
    fiveTermResidual: fiveTermResidual(constructionCost),
    lookupChargedWhenTransferred: !transferred || lookup.cost.total > 0,
    candidates: Object.freeze(sealedCandidates),
    catalogCount: w.seedCatalog.length,
    exploredCount: sealedCandidates.filter((c) => c.explored).length,
    wastedExplorationCost: wasted,
    baselineRetained: selected === w.baselineStrategyId,
  };
  return deepFreeze({ ...body, recordSha256: canonicalSha256(body) });
}

/** Learns and seals structural motif priors from the cold Domain A construction. */
export function learnSourceMemory(): { readonly source: ConstructionRecord; readonly memory: SealedStructuralMemory } {
  const source = constructDomain("DOMAIN_A_COMPUTE_SILICON", "COLD_START", null);
  const stats = new Map<PrimitiveId, { wins: number; losses: number }>();
  for (const c of source.candidates) {
    if (!c.explored) continue;
    const win = c.status === "VERIFIED_APPLIED" || c.status === "VERIFIED_NOT_SELECTED";
    for (const p of c.primitives) {
      const e = stats.get(p) ?? { wins: 0, losses: 0 };
      if (win) e.wins += 1;
      else e.losses += 1;
      stats.set(p, e);
    }
  }
  const priors = [...stats.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([primitive, e]) => Object.freeze({ primitive, structuralClass: STRUCTURAL_CLASS_OF[primitive], wins: e.wins, losses: e.losses }));
  const classStats = new Map<StructuralClass, { wins: number; losses: number }>();
  for (const p of priors) {
    const e = classStats.get(p.structuralClass) ?? { wins: 0, losses: 0 };
    e.wins += p.wins;
    e.losses += p.losses;
    classStats.set(p.structuralClass, e);
  }
  const classPriors = [...classStats.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([structuralClass, e]) => Object.freeze({ structuralClass, wins: e.wins, losses: e.losses }));
  return { source, memory: sealMemory(priors, classPriors, source.recordSha256) };
}

// ---------------------------------------------------------------------------------------------
// Advantage
// ---------------------------------------------------------------------------------------------

export interface TransferAdvantage {
  readonly domain: DomainId;
  readonly mode: TransferMode;
  readonly baselineStrategyId: string;
  readonly successorStrategyId: string;
  readonly oracleExact: boolean;
  readonly cExecBaseline: number;
  readonly cExecSuccessor: number;
  readonly cConstruct: number;
  readonly executionOnlyAdvantage: number;
  readonly breakEvenNStar: number | null;
  readonly singleRun: HorizonRow;
  readonly atN10: HorizonRow;
  readonly baselineRetained: boolean;
  readonly exploredCount: number;
  readonly wastedExplorationCost: number;
}

export function advantageOf(c: ConstructionRecord): TransferAdvantage {
  const exact = c.baselineOracleExact && c.selectedOracleExact;
  const cb = c.baselineExecutionCost.total;
  const cs = c.selectedExecutionCost.total;
  const cc = c.constructionCost.total;
  const u = exact ? 1 : 0;
  return Object.freeze({
    domain: c.domain,
    mode: c.mode,
    baselineStrategyId: c.baselineStrategyId,
    successorStrategyId: c.selectedStrategyId,
    oracleExact: exact,
    cExecBaseline: cb,
    cExecSuccessor: cs,
    cConstruct: cc,
    executionOnlyAdvantage: cs === 0 ? 0 : round12(cb / cs - 1),
    breakEvenNStar: exactBreakEvenNStar(u, u, cs, cb, cc, exact),
    singleRun: horizonAt(1, u, u, cs, cb, cc, exact),
    atN10: horizonAt(10, u, u, cs, cb, cc, exact),
    baselineRetained: c.baselineRetained,
    exploredCount: c.exploredCount,
    wastedExplorationCost: c.wastedExplorationCost,
  });
}

export interface AggregateTransfer {
  readonly mode: TransferMode;
  readonly domains: readonly DomainId[];
  readonly cExecBaseline: number;
  readonly cExecSuccessor: number;
  readonly cConstruct: number;
  readonly oracleExactCount: number;
  readonly breakEvenNStar: number | null;
  readonly singleRun: HorizonRow;
  readonly atN10: HorizonRow;
}

export function aggregateTransfer(mode: TransferMode, rows: readonly TransferAdvantage[]): AggregateTransfer {
  const cb = rows.reduce((a, r) => a + r.cExecBaseline, 0);
  const cs = rows.reduce((a, r) => a + r.cExecSuccessor, 0);
  const cc = rows.reduce((a, r) => a + r.cConstruct, 0);
  const exactCount = rows.filter((r) => r.oracleExact).length;
  const exact = exactCount === rows.length;
  const u = exact ? 1 : 0;
  return deepFreeze({
    mode,
    domains: rows.map((r) => r.domain),
    cExecBaseline: cb,
    cExecSuccessor: cs,
    cConstruct: cc,
    oracleExactCount: exactCount,
    breakEvenNStar: exactBreakEvenNStar(u, u, cs, cb, cc, exact),
    singleRun: horizonAt(1, u, u, cs, cb, cc, exact),
    atN10: horizonAt(10, u, u, cs, cb, cc, exact),
  });
}

export interface OodTransferAudit {
  readonly coldSelectedStrategyId: string;
  readonly transferSelectedStrategyId: string;
  readonly coldBaselineRetained: boolean;
  readonly transferBaselineRetained: boolean;
  readonly transferAbstained: boolean;
  readonly coldN10Verdict: PromotionVerdict;
  readonly transferN10Verdict: PromotionVerdict;
  readonly coldExploredCount: number;
  readonly transferExploredCount: number;
  readonly coldWastedExplorationCost: number;
  readonly transferWastedExplorationCost: number;
  readonly wastedExplorationReduction: number;
  readonly negativePriorsCutWastedExploration: boolean;
  readonly prunedByNegativePrior: readonly string[];
}

export interface M595Manifest {
  readonly contract: typeof M595_CONTRACT;
  readonly milestone: typeof M595_MILESTONE;
  readonly sequence: typeof E3_SEQUENCE;
  readonly pass: typeof M595_PASS;
  readonly prPosition: typeof M595_PR_POSITION;
  readonly newFiles: readonly string[];
  readonly m593ManifestSha256: string;
  readonly m594ManifestSha256: string;
  readonly sourceConstruction: ConstructionRecord;
  readonly sourceMemory: SealedStructuralMemory;
  readonly sourceMemoryVerified: boolean;
  readonly targetConstructions: readonly ConstructionRecord[];
  readonly targetAdvantages: readonly TransferAdvantage[];
  readonly coldAggregate: AggregateTransfer;
  readonly transferAggregate: AggregateTransfer;
  readonly constructReductionTransferVsCold: number;
  readonly breakEvenNStarCold: number | null;
  readonly breakEvenNStarTransfer: number | null;
  readonly breakEvenNStarCompression: number | null;
  readonly singleRunTransferHonestlyNotPromoted: boolean;
  readonly atN10TransferPromoted: boolean;
  readonly allTargetsOracleExact: boolean;
  readonly allConstructionBreakdownsConserved: boolean;
  readonly allLookupsCharged: boolean;
  readonly ood: OodTransferAudit;
  readonly transferStatus: "CROSS_DOMAIN_TRANSFER_VERIFIED_CPU_LIVE" | "FAIL";
  readonly honesty: E3HonestyBlock;
  readonly honestyFooter: typeof E3_HONESTY_FOOTER;
  readonly m595ManifestSha256: string;
}

let runCache: M595Manifest | null = null;

function buildM595ManifestUncached(): M595Manifest {
  const m594 = buildM594Manifest();
  const { source, memory } = learnSourceMemory();
  const constructions: ConstructionRecord[] = [];
  for (const d of [...TARGET_DOMAIN_IDS, OOD_DOMAIN_ID]) {
    constructions.push(constructDomain(d, "COLD_START", null));
    constructions.push(constructDomain(d, "Z_MEMORY_TRANSFER", memory));
  }
  const adv = constructions.map(advantageOf);
  const targets = TARGET_DOMAIN_IDS;
  const pick = (d: DomainId, mode: TransferMode): TransferAdvantage => {
    const r = adv.find((a) => a.domain === d && a.mode === mode);
    if (r === undefined) throw new Error("M595: missing advantage");
    return r;
  };
  const coldAggregate = aggregateTransfer("COLD_START", targets.map((d) => pick(d, "COLD_START")));
  const transferAggregate = aggregateTransfer("Z_MEMORY_TRANSFER", targets.map((d) => pick(d, "Z_MEMORY_TRANSFER")));
  const oodCold = pick(OOD_DOMAIN_ID, "COLD_START");
  const oodT = pick(OOD_DOMAIN_ID, "Z_MEMORY_TRANSFER");
  const oodTRec = constructions.find((c) => c.domain === OOD_DOMAIN_ID && c.mode === "Z_MEMORY_TRANSFER") as ConstructionRecord;
  const ood: OodTransferAudit = deepFreeze({
    coldSelectedStrategyId: oodCold.successorStrategyId,
    transferSelectedStrategyId: oodT.successorStrategyId,
    coldBaselineRetained: oodCold.baselineRetained,
    transferBaselineRetained: oodT.baselineRetained,
    transferAbstained: oodT.baselineRetained && oodT.atN10.verdict === "NOT_PROMOTED" && oodT.singleRun.verdict === "NOT_PROMOTED",
    coldN10Verdict: oodCold.atN10.verdict,
    transferN10Verdict: oodT.atN10.verdict,
    coldExploredCount: oodCold.exploredCount,
    transferExploredCount: oodT.exploredCount,
    coldWastedExplorationCost: oodCold.wastedExplorationCost,
    transferWastedExplorationCost: oodT.wastedExplorationCost,
    wastedExplorationReduction: oodCold.wastedExplorationCost === 0 ? 0 : round12(1 - oodT.wastedExplorationCost / oodCold.wastedExplorationCost),
    negativePriorsCutWastedExploration: oodT.wastedExplorationCost < oodCold.wastedExplorationCost,
    prunedByNegativePrior: oodTRec.candidates.filter((c) => c.status === "PRUNED_BY_NEGATIVE_PRIOR").map((c) => c.strategyId),
  });
  const targetAdvantages = adv.filter((a) => targets.includes(a.domain));
  const allTargetsOracleExact = targetAdvantages.every((a) => a.oracleExact) && source.selectedOracleExact;
  const allConstructionBreakdownsConserved = [source, ...constructions].every((c) => c.breakdownConserved && c.fiveTermResidual === 0);
  const allLookupsCharged = constructions.filter((c) => c.mode === "Z_MEMORY_TRANSFER").every((c) => c.lookupChargedWhenTransferred);
  const reduction = coldAggregate.cConstruct === 0 ? 0 : round12(1 - transferAggregate.cConstruct / coldAggregate.cConstruct);
  const compression =
    coldAggregate.breakEvenNStar !== null && transferAggregate.breakEvenNStar !== null && transferAggregate.breakEvenNStar > 0
      ? round12(coldAggregate.breakEvenNStar / transferAggregate.breakEvenNStar)
      : null;
  const singleRunNotPromoted = transferAggregate.singleRun.verdict === "NOT_PROMOTED";
  const atN10Promoted = transferAggregate.atN10.verdict === "PROMOTED";
  const memoryVerified = verifySealedMemory(memory);
  const ok =
    verifyM594Manifest(m594).accepted &&
    memoryVerified &&
    reduction > 0 &&
    allTargetsOracleExact &&
    allConstructionBreakdownsConserved &&
    allLookupsCharged &&
    atN10Promoted &&
    ood.transferAbstained &&
    ood.negativePriorsCutWastedExploration &&
    targets.every((d) => !pick(d, "Z_MEMORY_TRANSFER").baselineRetained);
  const body = {
    contract: M595_CONTRACT,
    milestone: M595_MILESTONE,
    sequence: E3_SEQUENCE,
    pass: M595_PASS,
    prPosition: M595_PR_POSITION,
    newFiles: M595_NEW_FILES,
    m593ManifestSha256: m594.m593ManifestSha256,
    m594ManifestSha256: m594.m594ManifestSha256,
    sourceConstruction: source,
    sourceMemory: memory,
    sourceMemoryVerified: memoryVerified,
    targetConstructions: Object.freeze(constructions),
    targetAdvantages: Object.freeze(adv),
    coldAggregate,
    transferAggregate,
    constructReductionTransferVsCold: reduction,
    breakEvenNStarCold: coldAggregate.breakEvenNStar,
    breakEvenNStarTransfer: transferAggregate.breakEvenNStar,
    breakEvenNStarCompression: compression,
    singleRunTransferHonestlyNotPromoted: singleRunNotPromoted,
    atN10TransferPromoted: atN10Promoted,
    allTargetsOracleExact,
    allConstructionBreakdownsConserved,
    allLookupsCharged,
    ood,
    transferStatus: ok ? ("CROSS_DOMAIN_TRANSFER_VERIFIED_CPU_LIVE" as const) : ("FAIL" as const),
    honesty: E3_HONESTY,
    honestyFooter: E3_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, m595ManifestSha256: canonicalSha256(body) });
}

export function buildM595Manifest(): M595Manifest {
  if (runCache === null) runCache = buildM595ManifestUncached();
  return runCache;
}

export function verifyM595Manifest(candidate: unknown): ClaimDecision {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  const codes: string[] = [];
  const { m595ManifestSha256, ...rest } = candidate;
  if (typeof m595ManifestSha256 !== "string" || canonicalSha256(rest) !== m595ManifestSha256) codes.push("MANIFEST_SEAL_MISMATCH");
  const expected = buildM595Manifest();
  if (m595ManifestSha256 !== expected.m595ManifestSha256) codes.push("LIVE_RECOMPUTATION_MISMATCH");
  if (candidate.m594ManifestSha256 !== expected.m594ManifestSha256) codes.push("M594_BINDING_MISMATCH");
  if (candidate.transferStatus !== "CROSS_DOMAIN_TRANSFER_VERIFIED_CPU_LIVE") codes.push("TRANSFER_NOT_VERIFIED");
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) };
}
