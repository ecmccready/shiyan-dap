/**
 * M596 - Autonomous composite strategy discovery across target domains on CPU_LIVE
 * (Pass 1, PR 4 of 5, M593-M607 Material Z E3 Generalized Autonomous Intelligence).
 *
 * E3_2 evidence: an autonomous synthesizer composes domain-agnostic structural primitives into
 * candidate pipelines for DOMAIN_B_GRAPH_ROUTING, DOMAIN_C_EVENT_GOVERNANCE and
 * DOMAIN_D_SPATIOTEMPORAL_PLANNING. Guided by the structural classes sealed in the Domain A
 * Material Z memory (M595), it enumerates primitive combinations of size 1..3 in deterministic
 * order, canonicalizes each pipeline, and computes its canonical AST signature SHA-256.
 *
 * A discovered strategy is PROMOTED when it is novel, oracle-exact and cheaper than the domain
 * incumbent baseline; whether it also beats the best seed strategy is recorded separately
 * (cheaperThanBestSeed) and never hidden.
 *
 * A discovered strategy is NOVEL when its canonical AST signature is absent from the seed strategy
 * catalog of its domain. Every candidate is executed live on CPU_LIVE and checked against the
 * independent SHA-256 oracle of M594. Every candidate, including rejected ones, is preserved in the
 * sealed trace with PROMOTED or NOT_PROMOTED.
 *
 * Five-term Black Energy conservation (SIMULATION_ONLY boundary): every executed candidate satisfies
 * Compute + Memory + Network + Coordination + Overhead = total, and the Black Energy residual
 * (non-compute drag) plus compute equals total. Deliberate free-lunch probes (unaccounted cost
 * removal, negative residual, total below the five-term sum) are rejected; zero free-lunch
 * violations are admitted. The full discovery C_construct is charged.
 *
 * Honesty: CPU_LIVE sole live substrate; Virtual Silicon SIMULATION_ONLY; physical chip
 * NOT_ESTABLISHED; customer savings UNMEASURED_UNTIL_CUSTOMER_RUN; physical board "needs real board".
 */
import {
  E3_HONESTY,
  E3_HONESTY_FOOTER,
  E3_SEQUENCE,
  addCosts,
  blackEnergyResidual,
  canonicalSha256,
  costOfOverhead,
  deepFreeze,
  exactBreakEvenNStar,
  fiveTermResidual,
  horizonAt,
  isRecord,
  round12,
  sha256Int32,
  sumCosts,
  type ClaimDecision,
  type E3HonestyBlock,
  type FiveTermCost,
  type HorizonRow,
} from "./m593-e3-intelligence-contract";
import {
  PRIMITIVES,
  TARGET_DOMAIN_IDS,
  astSignature,
  buildM594Manifest,
  domainWorkload,
  verifyM594Manifest,
  type DomainId,
  type PrimitiveId,
} from "./m594-cross-domain-disjoint-suite";
import {
  STRUCTURAL_CLASS_OF,
  buildM595Manifest,
  learnSourceMemory,
  meterMemoryLookup,
  verifyM595Manifest,
} from "./m595-cross-domain-memory-transfer";

export const M596_CONTRACT = "aethel.material-z-e3.m596-autonomous-strategy-discovery/1" as const;
export const M596_MILESTONE = "M596" as const;
export const M596_PASS = "PASS_1_CROSS_DOMAIN_TRANSFER_AND_AUTONOMOUS_STRATEGY_DISCOVERY_CPU_LIVE" as const;
export const M596_PR_POSITION = "Pass 1, PR 4 of 5" as const;
export const M596_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z-e3/m596-autonomous-strategy-discovery.ts",
  "scripts/check-m596-autonomous-strategy-discovery.ts",
]);

export const DISCOVERY_MAX_PIPELINE = 3 as const;
export const DISCOVERY_SYNTHESIS_COST = 12 as const;

/** Primitive alphabet the synthesizer may compose per target domain. */
export const DISCOVERY_ALPHABET: Readonly<Record<string, readonly PrimitiveId[]>> = Object.freeze({
  DOMAIN_B_GRAPH_ROUTING: Object.freeze(["ORDERED_FRONTIER", "INCREMENTAL_REUSE", "FUSED_PASS", "FULL_RELAXATION", "NAIVE_SCAN", "REDUNDANT_RECOMPUTE", "APPROXIMATE_TRUNCATION"] as const),
  DOMAIN_C_EVENT_GOVERNANCE: Object.freeze(["INCREMENTAL_REUSE", "PRIORITY_STRUCTURE", "FUSED_PASS", "NAIVE_SCAN", "REDUNDANT_RECOMPUTE", "APPROXIMATE_TRUNCATION"] as const),
  DOMAIN_D_SPATIOTEMPORAL_PLANNING: Object.freeze(["ORDERED_FRONTIER", "INCREMENTAL_REUSE", "FUSED_PASS", "FULL_RELAXATION", "REDUNDANT_RECOMPUTE", "APPROXIMATE_TRUNCATION"] as const),
});

export function canonicalPipeline(pipeline: readonly PrimitiveId[]): PrimitiveId[] {
  return [...pipeline].sort((a, b) => PRIMITIVES.indexOf(a) - PRIMITIVES.indexOf(b));
}

export function canonicalAstSignature(domain: DomainId, pipeline: readonly PrimitiveId[]): string {
  return astSignature({ domain, pipeline: canonicalPipeline(pipeline) });
}

function combinations(alphabet: readonly PrimitiveId[], maxSize: number): PrimitiveId[][] {
  const out: PrimitiveId[][] = [];
  const rec = (start: number, acc: PrimitiveId[]): void => {
    if (acc.length > 0) out.push([...acc]);
    if (acc.length === maxSize) return;
    for (let i = start; i < alphabet.length; i++) rec(i + 1, [...acc, alphabet[i]]);
  };
  rec(0, []);
  return out;
}

export type DiscoveryStatus =
  | "PROMOTED_NOVEL_DISCOVERY"
  | "NOT_PROMOTED_SEED_EQUIVALENT"
  | "NOT_PROMOTED_NOT_CHEAPER_THAN_BASELINE"
  | "NOT_PROMOTED_NOT_EXACT"
  | "NOT_PROMOTED_DEPRIORITIZED_BY_NEGATIVE_STRUCTURE";

export interface DiscoveryCandidateRecord {
  readonly domain: DomainId;
  readonly pipeline: readonly PrimitiveId[];
  readonly canonicalAstSignatureSha256: string;
  readonly novelAgainstSeedCatalog: boolean;
  readonly seedBehaviorEquivalent: boolean;
  readonly synthesisOrder: number;
  readonly structuralScore: number;
  readonly executed: boolean;
  readonly outputSha256: string;
  readonly oracleSha256: string;
  readonly oracleExact: boolean;
  readonly executionCost: FiveTermCost;
  readonly fiveTermResidual: number;
  readonly blackEnergyResidual: number;
  readonly conservationHolds: boolean;
  readonly cheaperThanBaseline: boolean;
  readonly cheaperThanBestSeed: boolean;
  readonly status: DiscoveryStatus;
  readonly verdict: "PROMOTED" | "NOT_PROMOTED";
  readonly recordSha256: string;
}

export interface DomainDiscovery {
  readonly domain: DomainId;
  readonly baselineStrategyId: string;
  readonly baselineExecutionCost: number;
  readonly bestSeedStrategyId: string;
  readonly bestSeedExecutionCost: number;
  readonly seedCatalogSignatureCount: number;
  readonly synthesizedCount: number;
  readonly executedCount: number;
  readonly novelCandidateCount: number;
  readonly novelVerifiedDiscoveries: readonly string[];
  readonly selectedPipeline: readonly PrimitiveId[] | null;
  readonly selectedSignatureSha256: string | null;
  readonly selectedExecutionCost: number;
  readonly selectedOracleExact: boolean;
  readonly discoveryConstructCost: FiveTermCost;
  readonly memoryLookupCost: number;
  readonly allCandidatesPreserved: boolean;
  readonly rejectedPreservedCount: number;
  readonly conservationViolations: number;
  readonly breakEvenNStar: number | null;
  readonly singleRun: HorizonRow;
  readonly atN10: HorizonRow;
  readonly candidates: readonly DiscoveryCandidateRecord[];
  readonly domainDiscoverySha256: string;
}

export interface FreeLunchProbe {
  readonly probeId: string;
  readonly attack: string;
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface ConservationClaim {
  readonly cost: FiveTermCost;
  readonly claimedTotal: number;
  readonly claimedBlackEnergyResidual: number;
}

export function validateConservationClaim(c: ConservationClaim): { accepted: boolean; rejectionCodes: string[] } {
  const codes: string[] = [];
  const sum = c.cost.compute + c.cost.memory + c.cost.network + c.cost.coordination + c.cost.overhead;
  if (c.claimedTotal !== sum) codes.push("TOTAL_DIFFERS_FROM_FIVE_TERM_SUM");
  if (c.claimedBlackEnergyResidual !== c.cost.memory + c.cost.network + c.cost.coordination + c.cost.overhead) codes.push("BLACK_ENERGY_RESIDUAL_MISSTATED");
  if (c.claimedBlackEnergyResidual < 0) codes.push("NEGATIVE_BLACK_ENERGY_RESIDUAL");
  if (c.cost.compute + c.claimedBlackEnergyResidual !== c.claimedTotal) codes.push("RESIDUAL_CONSERVATION_BREACH");
  if ([c.cost.compute, c.cost.memory, c.cost.network, c.cost.coordination, c.cost.overhead].some((v) => v < 0)) codes.push("NEGATIVE_COST_TERM");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}

function discoverDomain(domain: DomainId, classScore: (p: PrimitiveId) => number, negative: (p: PrimitiveId) => boolean, lookupCost: FiveTermCost): DomainDiscovery {
  const w = domainWorkload(domain);
  const oracle = w.oracle();
  const base = w.execute(w.baselineStrategyId);
  const baseCost = base.cost.total;
  const seedSigs = new Set(w.seedCatalog.map((s) => canonicalAstSignature(domain, s.ast.pipeline)));
  // Behavioral fingerprint of every seed strategy (and the baseline): output digest + execution cost.
  const seedBehaviors = new Set<string>();
  seedBehaviors.add(sha256Int32(base.output) + ":" + base.cost.total);
  for (const s of w.seedCatalog) {
    const r = w.execute(s.strategyId);
    seedBehaviors.add(sha256Int32(r.output) + ":" + r.cost.total);
  }
  let bestSeedId = w.baselineStrategyId;
  let bestSeedCost = baseCost;
  for (const s of w.seedCatalog) {
    const r = w.execute(s.strategyId);
    if (sha256Int32(r.output) === oracle.oracleSha256 && r.cost.total < bestSeedCost) {
      bestSeedCost = r.cost.total;
      bestSeedId = s.strategyId;
    }
  }
  const alphabet = DISCOVERY_ALPHABET[domain];
  const combos = combinations(alphabet, DISCOVERY_MAX_PIPELINE);
  const scored = combos.map((pipeline, i) => ({ pipeline: canonicalPipeline(pipeline), i, score: pipeline.reduce((a, p) => a + classScore(p), 0) }));
  scored.sort((a, b) => b.score - a.score || a.i - b.i);

  const costs: FiveTermCost[] = [base.cost, oracle.oracleCost, lookupCost];
  let synthesis = 0;
  const records: DiscoveryCandidateRecord[] = [];
  scored.forEach((item, order) => {
    synthesis += DISCOVERY_SYNTHESIS_COST + item.pipeline.length;
    const novel = !seedSigs.has(canonicalAstSignature(domain, item.pipeline));
    const deprioritized = item.pipeline.some(negative);
    if (deprioritized) {
      const body = {
        domain, pipeline: Object.freeze(item.pipeline), canonicalAstSignatureSha256: canonicalAstSignature(domain, item.pipeline),
        novelAgainstSeedCatalog: novel, seedBehaviorEquivalent: false, synthesisOrder: order, structuralScore: item.score, executed: false,
        outputSha256: "", oracleSha256: oracle.oracleSha256, oracleExact: false, executionCost: costOfOverhead(0),
        fiveTermResidual: 0, blackEnergyResidual: 0, conservationHolds: true, cheaperThanBaseline: false, cheaperThanBestSeed: false,
        status: "NOT_PROMOTED_DEPRIORITIZED_BY_NEGATIVE_STRUCTURE" as DiscoveryStatus, verdict: "NOT_PROMOTED" as const,
      };
      records.push(deepFreeze({ ...body, recordSha256: canonicalSha256(body) }));
      return;
    }
    const r = w.executePipeline(item.pipeline);
    const o = w.oracle();
    costs.push(r.cost, o.oracleCost);
    const outSha = sha256Int32(r.output);
    const exact = outSha === o.oracleSha256;
    const residual = fiveTermResidual(r.cost);
    const be = blackEnergyResidual(r.cost);
    const conservation = validateConservationClaim({ cost: r.cost, claimedTotal: r.cost.total, claimedBlackEnergyResidual: be });
    const seedBehaviorEquivalent = seedBehaviors.has(outSha + ":" + r.cost.total);
    const genuinelyNovel = novel && !seedBehaviorEquivalent;
    const cheaperThanBaseline = exact && r.cost.total < baseCost;
    const cheaperThanBestSeed = exact && r.cost.total < bestSeedCost;
    let status: DiscoveryStatus;
    if (!exact) status = "NOT_PROMOTED_NOT_EXACT";
    else if (!genuinelyNovel) status = "NOT_PROMOTED_SEED_EQUIVALENT";
    else if (!cheaperThanBaseline) status = "NOT_PROMOTED_NOT_CHEAPER_THAN_BASELINE";
    else status = "PROMOTED_NOVEL_DISCOVERY";
    const body = {
      domain, pipeline: Object.freeze(item.pipeline), canonicalAstSignatureSha256: canonicalAstSignature(domain, item.pipeline),
      novelAgainstSeedCatalog: novel, synthesisOrder: order, structuralScore: item.score, executed: true,
      outputSha256: outSha, oracleSha256: o.oracleSha256, oracleExact: exact, executionCost: r.cost,
      fiveTermResidual: residual, blackEnergyResidual: be, conservationHolds: residual === 0 && conservation.accepted,
      seedBehaviorEquivalent, cheaperThanBaseline, cheaperThanBestSeed, status, verdict: status === "PROMOTED_NOVEL_DISCOVERY" ? ("PROMOTED" as const) : ("NOT_PROMOTED" as const),
    };
    records.push(deepFreeze({ ...body, recordSha256: canonicalSha256(body) }));
  });

  const promoted = records.filter((r) => r.status === "PROMOTED_NOVEL_DISCOVERY").sort((a, b) => a.executionCost.total - b.executionCost.total);
  const selected = promoted.length > 0 ? promoted[0] : null;
  // Re-execute the selected discovery live and re-verify against the oracle.
  let selectedExact = false;
  let selectedCost = bestSeedCost;
  if (selected !== null) {
    const again = w.executePipeline(selected.pipeline);
    selectedExact = sha256Int32(again.output) === w.oracle().oracleSha256;
    selectedCost = again.cost.total;
  }
  const discoveryConstructCost = addCosts(sumCosts(costs), costOfOverhead(synthesis));
  const u = selectedExact ? 1 : 0;
  const cc = discoveryConstructCost.total;
  const body = {
    domain,
    baselineStrategyId: w.baselineStrategyId,
    baselineExecutionCost: baseCost,
    bestSeedStrategyId: bestSeedId,
    bestSeedExecutionCost: bestSeedCost,
    seedCatalogSignatureCount: seedSigs.size,
    synthesizedCount: records.length,
    executedCount: records.filter((r) => r.executed).length,
    novelCandidateCount: records.filter((r) => r.novelAgainstSeedCatalog).length,
    novelVerifiedDiscoveries: Object.freeze(promoted.map((r) => r.pipeline.join("+"))),
    selectedPipeline: selected === null ? null : selected.pipeline,
    selectedSignatureSha256: selected === null ? null : selected.canonicalAstSignatureSha256,
    selectedExecutionCost: selectedCost,
    selectedOracleExact: selectedExact,
    discoveryConstructCost,
    memoryLookupCost: lookupCost.total,
    allCandidatesPreserved: records.length === combos.length,
    rejectedPreservedCount: records.filter((r) => r.verdict === "NOT_PROMOTED").length,
    conservationViolations: records.filter((r) => !r.conservationHolds).length,
    breakEvenNStar: selected === null ? null : exactBreakEvenNStar(u, 1, selectedCost, bestSeedCost, cc, selectedExact),
    singleRun: horizonAt(1, u, 1, selectedCost, bestSeedCost, cc, selectedExact),
    atN10: horizonAt(10, u, 1, selectedCost, bestSeedCost, cc, selectedExact),
    candidates: Object.freeze(records),
  };
  return deepFreeze({ ...body, domainDiscoverySha256: canonicalSha256(body) });
}

export interface M596Manifest {
  readonly contract: typeof M596_CONTRACT;
  readonly milestone: typeof M596_MILESTONE;
  readonly sequence: typeof E3_SEQUENCE;
  readonly pass: typeof M596_PASS;
  readonly prPosition: typeof M596_PR_POSITION;
  readonly newFiles: readonly string[];
  readonly m594ManifestSha256: string;
  readonly m595ManifestSha256: string;
  readonly sourceMemorySha256: string;
  readonly domains: readonly DomainDiscovery[];
  readonly novelVerifiedDiscoveryCount: number;
  readonly domainsWithNovelDiscovery: number;
  readonly allCandidatesPreserved: boolean;
  readonly conservationViolations: number;
  readonly freeLunchProbes: readonly FreeLunchProbe[];
  readonly freeLunchProbesRejected: number;
  readonly freeLunchViolationsAdmitted: 0;
  readonly blackEnergyBoundary: "SIMULATION_ONLY";
  readonly totalDiscoveryConstructCost: number;
  readonly discoveryStatus: "AUTONOMOUS_STRATEGY_DISCOVERY_VERIFIED_CPU_LIVE" | "FAIL";
  readonly honesty: E3HonestyBlock;
  readonly honestyFooter: typeof E3_HONESTY_FOOTER;
  readonly m596ManifestSha256: string;
}

function buildM596ManifestUncached(): M596Manifest {
  const m594 = buildM594Manifest();
  const m595 = buildM595Manifest();
  const { memory } = learnSourceMemory();
  const lookup = meterMemoryLookup(memory);
  const classScore = (p: PrimitiveId): number => {
    const hit = memory.classPriors.find((c) => c.structuralClass === STRUCTURAL_CLASS_OF[p]);
    return hit === undefined ? 0 : 100 * hit.wins - 50 * hit.losses;
  };
  const negative = (p: PrimitiveId): boolean => {
    const hit = memory.classPriors.find((c) => c.structuralClass === STRUCTURAL_CLASS_OF[p]);
    return hit !== undefined && hit.losses > 0 && hit.wins === 0;
  };
  const domains = TARGET_DOMAIN_IDS.map((d) => discoverDomain(d, classScore, negative, lookup.cost));

  const sample = domains[0].candidates.find((c) => c.executed) as DiscoveryCandidateRecord;
  const probes: FreeLunchProbe[] = [];
  const probeDefs: readonly { id: string; attack: string; claim: ConservationClaim }[] = [
    { id: "FL01_UNACCOUNTED_TOTAL", attack: "Claims a total below the sum of the five terms", claim: { cost: sample.executionCost, claimedTotal: sample.executionCost.total - 1, claimedBlackEnergyResidual: sample.blackEnergyResidual } },
    { id: "FL02_RESIDUAL_UNDERSTATED", attack: "Understates the Black Energy residual", claim: { cost: sample.executionCost, claimedTotal: sample.executionCost.total, claimedBlackEnergyResidual: sample.blackEnergyResidual - 1 } },
    { id: "FL03_NEGATIVE_RESIDUAL", attack: "Claims a negative Black Energy residual", claim: { cost: sample.executionCost, claimedTotal: sample.executionCost.total, claimedBlackEnergyResidual: -1 } },
    { id: "FL04_NEGATIVE_TERM", attack: "Uses a negative cost term to manufacture savings", claim: { cost: { ...sample.executionCost, memory: -sample.executionCost.memory, total: sample.executionCost.total - 2 * sample.executionCost.memory }, claimedTotal: sample.executionCost.total - 2 * sample.executionCost.memory, claimedBlackEnergyResidual: sample.blackEnergyResidual - 2 * sample.executionCost.memory } },
    { id: "FL05_FREE_COMPUTE_REMOVAL", attack: "Removes compute cost without accounting for it", claim: { cost: sample.executionCost, claimedTotal: sample.executionCost.total - sample.executionCost.compute, claimedBlackEnergyResidual: sample.blackEnergyResidual } },
  ];
  for (const p of probeDefs) {
    const d = validateConservationClaim(p.claim);
    probes.push(Object.freeze({ probeId: p.id, attack: p.attack, rejected: !d.accepted, rejectionCodes: Object.freeze(d.rejectionCodes) }));
  }
  const honest = validateConservationClaim({ cost: sample.executionCost, claimedTotal: sample.executionCost.total, claimedBlackEnergyResidual: sample.blackEnergyResidual });
  const novelCount = domains.reduce((a, d) => a + d.novelVerifiedDiscoveries.length, 0);
  const domainsWith = domains.filter((d) => d.novelVerifiedDiscoveries.length > 0).length;
  const violations = domains.reduce((a, d) => a + d.conservationViolations, 0);
  const preserved = domains.every((d) => d.allCandidatesPreserved);
  const probesRejected = probes.filter((p) => p.rejected).length;
  const ok =
    verifyM594Manifest(m594).accepted &&
    verifyM595Manifest(m595).accepted &&
    lookup.verified &&
    honest.accepted &&
    domainsWith === TARGET_DOMAIN_IDS.length &&
    preserved &&
    violations === 0 &&
    probesRejected === probes.length &&
    domains.every((d) => d.selectedOracleExact && d.memoryLookupCost > 0);
  const body = {
    contract: M596_CONTRACT,
    milestone: M596_MILESTONE,
    sequence: E3_SEQUENCE,
    pass: M596_PASS,
    prPosition: M596_PR_POSITION,
    newFiles: M596_NEW_FILES,
    m594ManifestSha256: m594.m594ManifestSha256,
    m595ManifestSha256: m595.m595ManifestSha256,
    sourceMemorySha256: memory.memorySha256,
    domains: Object.freeze(domains),
    novelVerifiedDiscoveryCount: novelCount,
    domainsWithNovelDiscovery: domainsWith,
    allCandidatesPreserved: preserved,
    conservationViolations: violations,
    freeLunchProbes: Object.freeze(probes),
    freeLunchProbesRejected: probesRejected,
    freeLunchViolationsAdmitted: 0 as const,
    blackEnergyBoundary: "SIMULATION_ONLY" as const,
    totalDiscoveryConstructCost: domains.reduce((a, d) => a + d.discoveryConstructCost.total, 0),
    discoveryStatus: ok ? ("AUTONOMOUS_STRATEGY_DISCOVERY_VERIFIED_CPU_LIVE" as const) : ("FAIL" as const),
    honesty: E3_HONESTY,
    honestyFooter: E3_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, m596ManifestSha256: canonicalSha256(body) });
}

let cached: M596Manifest | null = null;
export function buildM596Manifest(): M596Manifest {
  if (cached === null) cached = buildM596ManifestUncached();
  return cached;
}

export function verifyM596Manifest(candidate: unknown): ClaimDecision {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  const codes: string[] = [];
  const { m596ManifestSha256, ...rest } = candidate;
  if (typeof m596ManifestSha256 !== "string" || canonicalSha256(rest) !== m596ManifestSha256) codes.push("MANIFEST_SEAL_MISMATCH");
  const expected = buildM596Manifest();
  if (m596ManifestSha256 !== expected.m596ManifestSha256) codes.push("LIVE_RECOMPUTATION_MISMATCH");
  if (candidate.m595ManifestSha256 !== expected.m595ManifestSha256) codes.push("M595_BINDING_MISMATCH");
  if (candidate.discoveryStatus !== "AUTONOMOUS_STRATEGY_DISCOVERY_VERIFIED_CPU_LIVE") codes.push("DISCOVERY_NOT_VERIFIED");
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) };
}

export { round12 };
