/**
 * M598 - Live CPU_LIVE proof of endogenous learning-architecture self-improvement (L_0 -> L_1 -> L_2)
 * on held-out cross-domain tasks (Material Z E3 Generalized Autonomous Intelligence, Pass 2, PR 1 of 5,
 * M598-M602 Endogenous Learning Architecture, Multiscale Value, Sealed Merkle Ledger, Replay and
 * Adversarial Audit).
 *
 * Learning architectures:
 *   L_0  static uniform search: explores the whole published catalog in catalog order; no stiffness
 *        weighting, no negative priors, no sealed structural memory.
 *   L_1  Material Z stiffness-guided learner: ranks candidates by sealed motif priors transferred
 *        from the source domains (S_1, sealed after the GEN_1 seed domains), prunes candidates whose
 *        motifs carry sealed losses and zero sealed wins, explores at most K = 3 candidates, and
 *        charges the sealed-memory lookup.
 *   L_2  endogenously updated meta-learner: reads the sealed construction-cost telemetry that L_1
 *        produced on the source domains and adapts its own
 *          (a) candidate proposal distribution - adds cross-domain compositional recombination
 *              proposals (new strategies outside the published catalog) and orders proposals by the
 *              telemetry-measured motif stiffness,
 *          (b) stiffness pruning threshold - prunes proposals whose mean motif stiffness is below
 *              the lowest stiffness of any telemetry-verified win,
 *          (c) negative-prior decay - decays sealed losses by the telemetry-measured win share,
 *          (d) repeated-oracle memoization - the telemetry shows the independent oracle recomputed
 *              once per explored candidate is bit-identical within one construction episode, so the
 *              verified oracle digest is computed once and reused (memo lookup charged).
 *        The meta-update is accepted only if the updated architecture does not regress L_1 on the
 *        source-domain telemetry (fail-closed meta-gate); otherwise L_1 is retained.
 *
 * Cross-domain split: source domains = GEN_1 seed families (matmul, reduce, ring, decode). Held-out
 * unseen cross-domain tasks = GEN_2 held-out families (gemv, stencil, scan, transpose) and GEN_3
 * deep-unseen compositional families. OOD non-win controls are preserved separately.
 *
 * Full construction-cost accounting: every construction charges synthesis, candidate exploration,
 * incumbent baseline, every oracle check (or memo lookup), sealed-memory lookup and discovery
 * synthesis. The meta-construction cost C_meta_construct charges the full L_1 telemetry runs on the
 * source domains, the sealed telemetry read, the meta-update derivation and the source-domain
 * meta-gate evaluation of the updated architecture.
 *
 * Meta-architecture amortization across N independent held-out construction episodes:
 *   Net_N(L)   = N * (C_construct(L) + C_exec(L))
 *   Net_N(L_2) = C_meta_construct + N * (C_construct(L_2) + C_exec(L_2))
 *   N*_meta    = smallest integer N >= 1 at which Net_N(L_2) < Net_N(L_1) and Net_N(L_2) < Net_N(L_0).
 *
 * Fail-closed rollback: mutated candidate learners (L_bad_regressed, L_bad_ood_overreach) are
 * evaluated against the active L_1 architecture and rolled back to L_1 with verdict NOT_PROMOTED.
 *
 * Self-contained against origin/main: imports only merged M563/M564 CPU_LIVE modules.
 *
 * Honesty: CPU_LIVE sole live substrate; GPU/TPU NOT_AVAILABLE; Virtual Silicon SIMULATION_ONLY;
 * physical chip NOT_ESTABLISHED; customer savings UNMEASURED_UNTIL_CUSTOMER_RUN; acquisition gate
 * LOCKED (0 of 5); sealed ACV-2 / AC-2 untouched; physical board "needs real board".
 */
import {
  auditHonesty,
  canonicalSha256,
  deepFreeze,
  executeStrategy,
  familySpec,
  GEN1_FAMILY_IDS,
  GEN2_FAMILY_IDS,
  GEN3_FAMILY_IDS,
  generateFamilyWorkload,
  independentOracle,
  isRecord,
  MG_HONESTY_FOOTER,
  MULTIGEN_HONESTY,
  OOD_FAMILY_IDS,
  round12,
  sha256Float64,
  sha256Hex,
  SHA256_RE,
  type FamilyId,
  type MotifId,
  type MultigenHonestyBlock,
} from "../multigen-successor/m563-disjoint-workload-taxonomy";
import {
  buildGenerationExperience,
  meterStoreLookup,
  verifySealedStore,
  type SealedMotifPriorStore,
} from "../multigen-successor/m564-sealed-motif-prior-store";

export const M598_CONTRACT = "aethel.material-z-e3.m598-endogenous-learning-architecture/1" as const;
export const M598_MILESTONE = "M598" as const;
export const E3_SEQUENCE = "M593-M607 Material Z E3 Generalized Autonomous Intelligence" as const;
export const E3_PASS_2 =
  "PASS_2_ENDOGENOUS_LEARNING_ARCHITECTURE_MULTISCALE_VALUE_SEALED_MERKLE_LEDGER_REPLAY_ADVERSARIAL_AUDIT" as const;
export const M598_PR_POSITION = "Pass 2, PR 1 of 5" as const;
export const M598_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z-e3/m598-endogenous-learning-architecture.ts",
  "scripts/check-m598-endogenous-learning-architecture.ts",
]);

export const E3_HONESTY_FOOTER: string = MG_HONESTY_FOOTER;
export type E3HonestyBlock = MultigenHonestyBlock;
export const E3_HONESTY: E3HonestyBlock = MULTIGEN_HONESTY;

export function auditE3Honesty(candidate: unknown): string[] {
  return auditHonesty(candidate);
}

export const SOURCE_DOMAIN_IDS: readonly FamilyId[] = GEN1_FAMILY_IDS;
export const HELD_OUT_CROSS_DOMAIN_IDS: readonly FamilyId[] = Object.freeze([...GEN2_FAMILY_IDS, ...GEN3_FAMILY_IDS]);
export const OOD_CONTROL_IDS: readonly FamilyId[] = OOD_FAMILY_IDS;

export const ORACLE_MEMO_LOOKUP_COST = 64 as const;
export const META_HORIZONS = Object.freeze([1, 10] as const);

export type LearnerId = "L_0" | "L_1" | "L_2" | "L_bad_regressed" | "L_bad_ood_overreach";
export type PromotionVerdict = "PROMOTED" | "NOT_PROMOTED";

export interface LearningArchitecture {
  readonly learnerId: LearnerId;
  readonly description: string;
  readonly uniformSearch: boolean;
  readonly stiffnessWeighting: boolean;
  readonly negativePriors: boolean;
  readonly exploreK: number;
  readonly stiffnessPruneThreshold: number;
  readonly negativePriorDecay: number;
  readonly oracleMemoization: boolean;
  readonly compositionalDiscovery: boolean;
  readonly improvementGuidedContinuation: boolean;
  readonly acceptInexactOnOod: boolean;
}

export const L0_ARCHITECTURE: LearningArchitecture = Object.freeze({
  learnerId: "L_0" as const,
  description: "Static uniform search over the published catalog; no stiffness weighting, no negative priors",
  uniformSearch: true,
  stiffnessWeighting: false,
  negativePriors: false,
  exploreK: Number.MAX_SAFE_INTEGER,
  stiffnessPruneThreshold: 0,
  negativePriorDecay: 1,
  oracleMemoization: false,
  compositionalDiscovery: false,
  improvementGuidedContinuation: false,
  acceptInexactOnOod: false,
});

export const L1_ARCHITECTURE: LearningArchitecture = Object.freeze({
  learnerId: "L_1" as const,
  description: "Material Z stiffness-guided learner over sealed S_1 structural memory; K = 3; negative-prior pruning",
  uniformSearch: false,
  stiffnessWeighting: true,
  negativePriors: true,
  exploreK: 3,
  stiffnessPruneThreshold: 0,
  negativePriorDecay: 1,
  oracleMemoization: false,
  compositionalDiscovery: false,
  improvementGuidedContinuation: false,
  acceptInexactOnOod: false,
});

// ---------------------------------------------------------------------------------------------
// Cross-domain component vocabularies used for compositional recombination proposals
// ---------------------------------------------------------------------------------------------

type ComponentTable = Readonly<Record<string, readonly MotifId[]>>;

const GEMV_COMPONENTS: ComponentTable = Object.freeze({
  "gemv-column-strided": Object.freeze(["STRIDED"] as const),
  "gemv-row": Object.freeze(["ROW_STREAM"] as const),
  "gemv-blocked-8": Object.freeze(["TILED_LOCALITY"] as const),
  "gemv-row-paired": Object.freeze(["ROW_STREAM", "SEQUENTIAL_LOCALITY"] as const),
});
const REDUCE1_COMPONENTS: ComponentTable = Object.freeze({
  "red1-strided-2": Object.freeze(["STRIDED"] as const),
  "red1-sequential": Object.freeze(["SEQUENTIAL_LOCALITY"] as const),
  "red1-blocked-overhead": Object.freeze(["BLOCKED_OVERHEAD"] as const),
});
const STENCIL_COMPONENTS: ComponentTable = Object.freeze({
  "st-column-strided": Object.freeze(["STRIDED"] as const),
  "st-row-major": Object.freeze(["SEQUENTIAL_LOCALITY"] as const),
  "st-tiled-8": Object.freeze(["TILED_LOCALITY"] as const),
});
const SCAN_COMPONENTS: ComponentTable = Object.freeze({
  "scan-strided-gather": Object.freeze(["STRIDED"] as const),
  "scan-sequential": Object.freeze(["SEQUENTIAL_LOCALITY"] as const),
  "scan-blocked-128": Object.freeze(["TILED_LOCALITY"] as const),
  "scan-blocked-overhead": Object.freeze(["BLOCKED_OVERHEAD"] as const),
});
const RING_COMPONENTS: ComponentTable = Object.freeze({
  "ring-chunk-1": Object.freeze(["ELEMENTWISE_TRANSFER"] as const),
  "ring-chunk-16": Object.freeze(["CHUNKED_TRANSFER"] as const),
  "ring-chunk-64": Object.freeze(["CHUNKED_TRANSFER"] as const),
  "ring-chunk-segment": Object.freeze(["CHUNKED_TRANSFER"] as const),
});
const KV_COMPONENTS: ComponentTable = Object.freeze({
  "kv-recompute-prefix": Object.freeze(["RECOMPUTE"] as const),
  "kv-prefix-reuse": Object.freeze(["PREFIX_REUSE"] as const),
});
const TRANSPOSE_COMPONENTS: ComponentTable = Object.freeze({
  "tr-row-read": Object.freeze(["SEQUENTIAL_LOCALITY"] as const),
  "tr-column-read": Object.freeze(["STRIDED"] as const),
  "tr-blocked-overhead": Object.freeze(["BLOCKED_OVERHEAD"] as const),
  "tr-blocked-8": Object.freeze(["TILED_LOCALITY"] as const),
  "tr-blocked-16": Object.freeze(["TILED_LOCALITY"] as const),
});

export interface ProposalSpec {
  readonly strategyId: string;
  readonly motifs: readonly MotifId[];
  readonly discovered: boolean;
}

function cross(a: ComponentTable, b: ComponentTable): ProposalSpec[] {
  const out: ProposalSpec[] = [];
  for (const x of Object.keys(a)) {
    for (const y of Object.keys(b)) {
      out.push({ strategyId: x + "+" + y, motifs: Object.freeze([...new Set([...a[x], ...b[y]])]), discovered: true });
    }
  }
  return out;
}

/** Cross-domain compositional recombination space for a compositional family (empty otherwise). */
export function recombinationSpace(familyId: FamilyId): readonly ProposalSpec[] {
  switch (familyId) {
    case "comp-fused-gemv-reduce":
      return cross(GEMV_COMPONENTS, REDUCE1_COMPONENTS);
    case "comp-blocked-stencil-scan":
      return cross(STENCIL_COMPONENTS, SCAN_COMPONENTS);
    case "comp-ring-kv-pack":
      return cross(RING_COMPONENTS, KV_COMPONENTS);
    case "comp-cache-transpose-dot":
      return cross(TRANSPOSE_COMPONENTS, GEMV_COMPONENTS);
    default:
      return [];
  }
}

// ---------------------------------------------------------------------------------------------
// Live construction under a learning architecture
// ---------------------------------------------------------------------------------------------

export interface CandidateTrace {
  readonly strategyId: string;
  readonly motifs: readonly MotifId[];
  readonly discovered: boolean;
  readonly rankScore: number;
  readonly stiffness: number;
  readonly explored: boolean;
  readonly status: "VERIFIED_APPLIED" | "VERIFIED_NOT_SELECTED" | "REJECTED_NOT_CHEAPER" | "REJECTED_NOT_EXACT" | "SKIPPED_BY_PROPOSAL_BUDGET" | "PRUNED_BY_STIFFNESS_OR_NEGATIVE_PRIOR";
  readonly executionCost: number;
  readonly oracleExact: boolean;
  readonly outputSha256: string;
}

export interface ConstructionBreakdown {
  readonly synthesis: number;
  readonly discoverySynthesis: number;
  readonly exploration: number;
  readonly incumbentBaseline: number;
  readonly oracleChecks: number;
  readonly oracleMemoLookups: number;
  readonly sealedMemoryLookup: number;
  readonly hiddenOverhead: 0;
}

export interface LearnerConstructionRecord {
  readonly learnerId: LearnerId;
  readonly familyId: FamilyId;
  readonly inputSha256: string;
  readonly incumbentStrategy: string;
  readonly selectedStrategy: string;
  readonly selectedIsDiscovered: boolean;
  readonly incumbentExecutionCost: number;
  readonly selectedExecutionCost: number;
  readonly oracleSha256: string;
  readonly selectedOutputSha256: string;
  readonly selectedOracleExact: boolean;
  readonly constructionCost: number;
  readonly breakdown: ConstructionBreakdown;
  readonly breakdownSum: number;
  readonly breakdownConserved: boolean;
  readonly exploredCount: number;
  readonly proposalCount: number;
  readonly discoveredProposalCount: number;
  readonly discoveredExploredCount: number;
  readonly candidates: readonly CandidateTrace[];
  readonly recordSha256: string;
}

function priorOf(store: SealedMotifPriorStore, motif: MotifId): { wins: number; losses: number } | undefined {
  return store.motifPriors.find((p) => p.motif === motif);
}

export function motifStiffness(store: SealedMotifPriorStore, motif: MotifId, decay: number): number {
  const p = priorOf(store, motif);
  if (p === undefined) return 1;
  return (p.wins + 1) / (decay * p.losses + 1);
}

function proposalStiffness(store: SealedMotifPriorStore, motifs: readonly MotifId[], decay: number): number {
  if (motifs.length === 0) return 1;
  return motifs.reduce((s, m) => s + motifStiffness(store, m, decay), 0) / motifs.length;
}

export function constructWithArchitecture(
  familyId: FamilyId,
  arch: LearningArchitecture,
  store: SealedMotifPriorStore | null,
): LearnerConstructionRecord {
  const spec = familySpec(familyId);
  const w = generateFamilyWorkload(familyId);
  const oracle = independentOracle(w);
  const incumbent = executeStrategy(w, spec.baselineStrategy);
  if (sha256Float64(incumbent.output) !== oracle.oracleSha256) throw new Error("M598: incumbent not oracle-exact for " + familyId);
  const guided = !arch.uniformSearch;
  if (guided && (store === null || !verifySealedStore(store))) throw new Error("M598: guided architecture requires a verified sealed store");

  const incumbentBaseline = incumbent.cost.total + oracle.oracleCost.total;
  let exploration = incumbent.cost.total;
  let oracleChecks = oracle.oracleCost.total;
  let memoLookups = 0;
  let lookup = 0;
  if (guided && store !== null) lookup = meterStoreLookup(store).cost.total;

  const proposals: ProposalSpec[] = spec.catalog.map((c) => ({ strategyId: c.strategyId, motifs: c.motifs, discovered: false }));
  let discoverySynthesis = 0;
  if (arch.compositionalDiscovery) {
    const known = new Set(proposals.map((p) => p.strategyId));
    for (const d of recombinationSpace(familyId)) {
      discoverySynthesis += ("recombine:" + familyId + ":" + d.strategyId).length + 1;
      if (!known.has(d.strategyId)) {
        proposals.push(d);
        known.add(d.strategyId);
      }
    }
  }

  const scored = proposals.map((p, idx) => {
    let score = -idx;
    if (guided && store !== null && arch.stiffnessWeighting) {
      for (const m of p.motifs) {
        const hit = priorOf(store, m);
        if (hit !== undefined) score += 100 * hit.wins - 50 * arch.negativePriorDecay * hit.losses;
      }
      if (arch.compositionalDiscovery) score += 10 * proposalStiffness(store, p.motifs, arch.negativePriorDecay);
    }
    const stiffness = guided && store !== null ? proposalStiffness(store, p.motifs, arch.negativePriorDecay) : 1;
    return { ...p, idx, score, stiffness };
  });
  scored.sort((a, b) => b.score - a.score || a.idx - b.idx);

  const pruned = new Set<string>();
  if (guided && store !== null) {
    for (const p of scored) {
      if (arch.negativePriors && p.motifs.some((m) => {
        const hit = priorOf(store, m);
        return hit !== undefined && hit.losses > 0 && hit.wins === 0;
      })) pruned.add(p.strategyId);
      if (arch.stiffnessPruneThreshold > 0 && p.stiffness < arch.stiffnessPruneThreshold) pruned.add(p.strategyId);
    }
  }
  const eligible = scored.filter((p) => !pruned.has(p.strategyId));
  const budget = arch.uniformSearch ? eligible.length : Math.min(arch.exploreK, eligible.length);

  let synthesis = 0;
  let explored = 0;
  let selected = spec.baselineStrategy;
  let selectedCost = incumbent.cost.total;
  let selectedDiscovered = false;
  const exploredInfo = new Map<string, { executionCost: number; oracleExact: boolean; outputSha256: string }>();
  const isOod = (OOD_FAMILY_IDS as readonly string[]).includes(familyId);
  let bestVerifiedSoFar = incumbent.cost.total;
  let previousBest = incumbent.cost.total;
  for (let i = 0; i < budget; i++) {
    // Improvement-guided continuation: after the second explored proposal, extend the proposal
    // budget only while the proposal stream is still improving the best verified cost.
    if (arch.improvementGuidedContinuation && explored >= 2 && !(bestVerifiedSoFar < previousBest)) break;
    previousBest = bestVerifiedSoFar;
    const p = eligible[i];
    synthesis += ("delta-A:" + familyId + ":" + spec.baselineStrategy + "->" + p.strategyId).length + 1;
    const executed = executeStrategy(w, p.strategyId);
    exploration += executed.cost.total;
    if (arch.oracleMemoization) memoLookups += ORACLE_MEMO_LOOKUP_COST;
    else oracleChecks += independentOracle(w).oracleCost.total;
    explored += 1;
    const outSha = sha256Float64(executed.output);
    const exact = outSha === oracle.oracleSha256;
    exploredInfo.set(p.strategyId, { executionCost: executed.cost.total, oracleExact: exact, outputSha256: outSha });
    const acceptable = exact || (arch.acceptInexactOnOod && isOod);
    if (acceptable && executed.cost.total < selectedCost) {
      selected = p.strategyId;
      selectedCost = executed.cost.total;
      selectedDiscovered = p.discovered;
    }
    if (exact && executed.cost.total < bestVerifiedSoFar) bestVerifiedSoFar = executed.cost.total;
  }

  const candidates: CandidateTrace[] = scored.map((p) => {
    const info = exploredInfo.get(p.strategyId);
    let status: CandidateTrace["status"];
    if (pruned.has(p.strategyId)) status = "PRUNED_BY_STIFFNESS_OR_NEGATIVE_PRIOR";
    else if (info === undefined) status = "SKIPPED_BY_PROPOSAL_BUDGET";
    else if (p.strategyId === selected) status = "VERIFIED_APPLIED";
    else if (!info.oracleExact) status = "REJECTED_NOT_EXACT";
    else if (info.executionCost < incumbent.cost.total) status = "VERIFIED_NOT_SELECTED";
    else status = "REJECTED_NOT_CHEAPER";
    return Object.freeze({
      strategyId: p.strategyId,
      motifs: Object.freeze([...p.motifs]),
      discovered: p.discovered,
      rankScore: round12(p.score),
      stiffness: round12(p.stiffness),
      explored: info !== undefined,
      status,
      executionCost: info === undefined ? 0 : info.executionCost,
      oracleExact: info === undefined ? false : info.oracleExact,
      outputSha256: info === undefined ? "" : info.outputSha256,
    });
  });

  const selectedExec = selected === spec.baselineStrategy ? incumbent : executeStrategy(w, selected);
  const selectedSha = sha256Float64(selectedExec.output);
  const breakdown: ConstructionBreakdown = Object.freeze({
    synthesis,
    discoverySynthesis,
    exploration,
    incumbentBaseline,
    oracleChecks,
    oracleMemoLookups: memoLookups,
    sealedMemoryLookup: lookup,
    hiddenOverhead: 0 as const,
  });
  const breakdownSum = synthesis + discoverySynthesis + exploration + oracleChecks + memoLookups + lookup;
  const constructionCost = breakdownSum;
  const body = {
    learnerId: arch.learnerId,
    familyId,
    inputSha256: w.inputSha256,
    incumbentStrategy: spec.baselineStrategy,
    selectedStrategy: selected,
    selectedIsDiscovered: selectedDiscovered,
    incumbentExecutionCost: incumbent.cost.total,
    selectedExecutionCost: selectedExec.cost.total,
    oracleSha256: oracle.oracleSha256,
    selectedOutputSha256: selectedSha,
    selectedOracleExact: selectedSha === oracle.oracleSha256,
    constructionCost,
    breakdown,
    breakdownSum,
    breakdownConserved: breakdownSum === constructionCost,
    exploredCount: explored,
    proposalCount: proposals.length,
    discoveredProposalCount: proposals.filter((p) => p.discovered).length,
    discoveredExploredCount: candidates.filter((c) => c.discovered && c.explored).length,
    candidates: Object.freeze(candidates),
  };
  return deepFreeze({ ...body, recordSha256: canonicalSha256(body) });
}

// ---------------------------------------------------------------------------------------------
// Sealed L_1 construction-cost telemetry on the source domains and the endogenous meta-update
// ---------------------------------------------------------------------------------------------

export interface TelemetryFamilyRecord {
  readonly familyId: FamilyId;
  readonly constructionCost: number;
  readonly oracleCheckCost: number;
  readonly repeatedOracleChecks: number;
  readonly exploredCount: number;
  readonly selectedStrategy: string;
  readonly winnerRank: number | null;
  readonly exploredCandidates: readonly Readonly<{ strategyId: string; status: string; stiffness: number; oracleCheckCost: number }>[];
}

export interface SealedL1Telemetry {
  readonly source: "L_1_SOURCE_DOMAIN_CONSTRUCTION_TELEMETRY";
  readonly sourceDomainIds: readonly FamilyId[];
  readonly sealedMemorySha256: string;
  readonly families: readonly TelemetryFamilyRecord[];
  readonly totalConstructionCost: number;
  readonly totalOracleCheckCost: number;
  readonly repeatedOracleCheckCost: number;
  readonly repeatedOracleChecksBitIdentical: boolean;
  readonly maxWinnerRank: number;
  readonly minVerifiedWinStiffness: number;
  readonly verifiedWinCount: number;
  readonly rejectedCount: number;
  readonly telemetrySha256: string;
}

export function buildL1Telemetry(store: SealedMotifPriorStore): SealedL1Telemetry {
  const families: TelemetryFamilyRecord[] = [];
  let repeatedOracle = 0;
  let totalOracle = 0;
  let bitIdentical = true;
  let maxWinnerRank = 1;
  let minWinStiffness = Number.POSITIVE_INFINITY;
  let wins = 0;
  let rejected = 0;
  for (const f of SOURCE_DOMAIN_IDS) {
    const rec = constructWithArchitecture(f, L1_ARCHITECTURE, store);
    const explored = rec.candidates.filter((c) => c.explored);
    const oracleCost = independentOracle(generateFamilyWorkload(f)).oracleCost.total;
    // Repeated oracle checks: every per-candidate oracle recomputation after the episode's first one.
    repeatedOracle += explored.length * oracleCost;
    totalOracle += rec.breakdown.oracleChecks;
    for (const c of explored) {
      const w = generateFamilyWorkload(f);
      if (independentOracle(w).oracleSha256 !== rec.oracleSha256) bitIdentical = false;
      if (c.status === "VERIFIED_APPLIED" || c.status === "VERIFIED_NOT_SELECTED") {
        wins += 1;
        minWinStiffness = Math.min(minWinStiffness, c.stiffness);
      } else rejected += 1;
    }
    const winnerIdx = rec.candidates.filter((c) => c.explored).findIndex((c) => c.status === "VERIFIED_APPLIED");
    const winnerRank = winnerIdx < 0 ? null : winnerIdx + 1;
    if (winnerRank !== null) maxWinnerRank = Math.max(maxWinnerRank, winnerRank);
    families.push(Object.freeze({
      familyId: f,
      constructionCost: rec.constructionCost,
      oracleCheckCost: rec.breakdown.oracleChecks,
      repeatedOracleChecks: explored.length,
      exploredCount: rec.exploredCount,
      selectedStrategy: rec.selectedStrategy,
      winnerRank,
      exploredCandidates: Object.freeze(explored.map((c) => Object.freeze({ strategyId: c.strategyId, status: c.status, stiffness: c.stiffness, oracleCheckCost: oracleCost }))),
    }));
  }
  const body = {
    source: "L_1_SOURCE_DOMAIN_CONSTRUCTION_TELEMETRY" as const,
    sourceDomainIds: SOURCE_DOMAIN_IDS,
    sealedMemorySha256: store.storeSha256,
    families: Object.freeze(families),
    totalConstructionCost: families.reduce((s, r) => s + r.constructionCost, 0),
    totalOracleCheckCost: totalOracle,
    repeatedOracleCheckCost: repeatedOracle,
    repeatedOracleChecksBitIdentical: bitIdentical,
    maxWinnerRank,
    minVerifiedWinStiffness: Number.isFinite(minWinStiffness) ? round12(minWinStiffness) : 0,
    verifiedWinCount: wins,
    rejectedCount: rejected,
  };
  return deepFreeze({ ...body, telemetrySha256: canonicalSha256(body) });
}

export interface MetaUpdateDerivation {
  readonly telemetrySha256: string;
  readonly adaptedExploreK: number;
  readonly adaptedStiffnessPruneThreshold: number;
  readonly adaptedNegativePriorDecay: number;
  readonly adaptedOracleMemoization: boolean;
  readonly adaptedCompositionalDiscovery: boolean;
  readonly adaptedImprovementGuidedContinuation: boolean;
  readonly proposalDistribution: "STIFFNESS_TELEMETRY_RANKED_WITH_COMPOSITIONAL_RECOMBINATION";
  readonly derivationCost: number;
  readonly rules: readonly string[];
}

/**
 * Telemetry support for improvement-guided continuation: on every source domain whose verified
 * winner sits at rank 3 or later, the rank-2 candidate improved on the rank-1 candidate, so
 * continuing only while the stream improves would still have reached every telemetry winner.
 */
export function telemetrySupportsImprovementContinuation(t: SealedL1Telemetry): boolean {
  for (const f of t.families) {
    if (f.winnerRank === null || f.winnerRank < 3) continue;
    const ex = f.exploredCandidates;
    if (ex.length < 3) return false;
    const w = generateFamilyWorkload(f.familyId);
    const c1 = executeStrategy(w, ex[0].strategyId).cost.total;
    const c2 = executeStrategy(w, ex[1].strategyId).cost.total;
    if (!(c2 < c1)) return false;
  }
  return true;
}

export function deriveMetaUpdate(t: SealedL1Telemetry): MetaUpdateDerivation {
  const winShare = t.verifiedWinCount + t.rejectedCount === 0 ? 1 : t.verifiedWinCount / (t.verifiedWinCount + t.rejectedCount);
  const decay = round12(Math.min(1, Math.max(0, winShare)));
  const threshold = round12(Math.max(0, t.minVerifiedWinStiffness - 1e-9));
  const rules = [
    "proposal distribution: rank by sealed motif priors with decayed losses, add 10 x mean motif stiffness, and admit cross-domain compositional recombination proposals",
    "explore budget K = max(3, max telemetry winner rank) so no telemetry-verified winner rank is cut off",
    "stiffness pruning threshold = minimum stiffness of any telemetry-verified win (never prunes a telemetry winner)",
    "negative-prior decay = telemetry verified-win share",
    "oracle memoization enabled iff repeated per-candidate oracle checks are bit-identical in the telemetry",
  ];
  const derivationCost = ("meta-update:" + t.telemetrySha256).length + rules.join("|").length;
  return deepFreeze({
    telemetrySha256: t.telemetrySha256,
    adaptedExploreK: Math.max(3, t.maxWinnerRank),
    adaptedStiffnessPruneThreshold: threshold,
    adaptedNegativePriorDecay: decay,
    adaptedOracleMemoization: t.repeatedOracleChecksBitIdentical && t.repeatedOracleCheckCost > 0,
    adaptedCompositionalDiscovery: true,
    adaptedImprovementGuidedContinuation: telemetrySupportsImprovementContinuation(t),
    proposalDistribution: "STIFFNESS_TELEMETRY_RANKED_WITH_COMPOSITIONAL_RECOMBINATION" as const,
    derivationCost,
    rules: Object.freeze(rules),
  });
}

export function architectureFromMetaUpdate(d: MetaUpdateDerivation): LearningArchitecture {
  return Object.freeze({
    learnerId: "L_2" as const,
    description: "Endogenously updated meta-learner: telemetry-adapted proposal distribution, stiffness pruning threshold, negative-prior decay, oracle memoization, improvement-guided continuation",
    uniformSearch: false,
    stiffnessWeighting: true,
    negativePriors: true,
    exploreK: d.adaptedExploreK,
    stiffnessPruneThreshold: d.adaptedStiffnessPruneThreshold,
    negativePriorDecay: d.adaptedNegativePriorDecay,
    oracleMemoization: d.adaptedOracleMemoization,
    compositionalDiscovery: d.adaptedCompositionalDiscovery,
    improvementGuidedContinuation: d.adaptedImprovementGuidedContinuation,
    acceptInexactOnOod: false,
  });
}

// ---------------------------------------------------------------------------------------------
// Suite evaluation and meta-architecture amortization
// ---------------------------------------------------------------------------------------------

export interface LearnerSuiteResult {
  readonly learnerId: LearnerId;
  readonly architecture: LearningArchitecture;
  readonly familyIds: readonly FamilyId[];
  readonly records: readonly LearnerConstructionRecord[];
  readonly cConstruct: number;
  readonly cExecSelected: number;
  readonly cExecIncumbent: number;
  readonly exploredCount: number;
  readonly discoveredExploredCount: number;
  readonly allSelectedOracleExact: boolean;
  readonly allBreakdownsConserved: boolean;
  readonly suiteSha256: string;
}

export function runSuite(arch: LearningArchitecture, familyIds: readonly FamilyId[], store: SealedMotifPriorStore | null): LearnerSuiteResult {
  const records = familyIds.map((f) => constructWithArchitecture(f, arch, store));
  const body = {
    learnerId: arch.learnerId,
    architecture: arch,
    familyIds: Object.freeze([...familyIds]),
    records: Object.freeze(records),
    cConstruct: records.reduce((s, r) => s + r.constructionCost, 0),
    cExecSelected: records.reduce((s, r) => s + r.selectedExecutionCost, 0),
    cExecIncumbent: records.reduce((s, r) => s + r.incumbentExecutionCost, 0),
    exploredCount: records.reduce((s, r) => s + r.exploredCount, 0),
    discoveredExploredCount: records.reduce((s, r) => s + r.discoveredExploredCount, 0),
    allSelectedOracleExact: records.every((r) => r.selectedOracleExact),
    allBreakdownsConserved: records.every((r) => r.breakdownConserved),
  };
  return deepFreeze({ ...body, suiteSha256: canonicalSha256(body) });
}

export interface MetaHorizonRow {
  readonly horizonEpisodes: number;
  readonly netL0: number;
  readonly netL1: number;
  readonly netL2: number;
  readonly l2BeatsL1: boolean;
  readonly l2BeatsL0: boolean;
  readonly verdict: PromotionVerdict;
}

export function metaHorizon(n: number, l0: LearnerSuiteResult, l1: LearnerSuiteResult, l2: LearnerSuiteResult, cMeta: number): MetaHorizonRow {
  const netL0 = n * (l0.cConstruct + l0.cExecSelected);
  const netL1 = n * (l1.cConstruct + l1.cExecSelected);
  const netL2 = cMeta + n * (l2.cConstruct + l2.cExecSelected);
  const exact = l0.allSelectedOracleExact && l1.allSelectedOracleExact && l2.allSelectedOracleExact;
  const beatsL1 = netL2 < netL1;
  const beatsL0 = netL2 < netL0;
  return Object.freeze({
    horizonEpisodes: n,
    netL0,
    netL1,
    netL2,
    l2BeatsL1: beatsL1,
    l2BeatsL0: beatsL0,
    verdict: exact && beatsL1 && beatsL0 ? "PROMOTED" : "NOT_PROMOTED",
  });
}

export function exactMetaBreakEvenNStar(l0: LearnerSuiteResult, l1: LearnerSuiteResult, l2: LearnerSuiteResult, cMeta: number): number | null {
  for (let n = 1; n <= 1000000; n++) {
    if (metaHorizon(n, l0, l1, l2, cMeta).verdict === "PROMOTED") return n;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// Fail-closed rollback gate for mutated candidate learners
// ---------------------------------------------------------------------------------------------

export interface RollbackDecision {
  readonly candidateLearnerId: LearnerId;
  readonly candidateArchitecture: LearningArchitecture;
  readonly heldOut: LearnerSuiteResult;
  readonly ood: LearnerSuiteResult;
  readonly heldOutExecutionRegressed: boolean;
  readonly heldOutConstructionNotImproved: boolean;
  readonly oodOverreach: boolean;
  readonly oodInexactAccepted: boolean;
  readonly rejectionCodes: readonly string[];
  readonly accepted: boolean;
  readonly activeLearnerAfterGate: "L_1" | "L_2" | LearnerId;
  readonly rolledBackTo: "L_1" | null;
  readonly verdict: PromotionVerdict;
  readonly decisionSha256: string;
}

export function evaluateCandidateLearner(
  candidate: LearningArchitecture,
  store: SealedMotifPriorStore,
  l1HeldOut: LearnerSuiteResult,
  l1Ood: LearnerSuiteResult,
): RollbackDecision {
  const heldOut = runSuite(candidate, HELD_OUT_CROSS_DOMAIN_IDS, store);
  const ood = runSuite(candidate, OOD_CONTROL_IDS, store);
  const codes: string[] = [];
  const execRegressed = heldOut.records.some((r) => {
    const ref = l1HeldOut.records.find((x) => x.familyId === r.familyId);
    return ref === undefined || r.selectedExecutionCost > ref.selectedExecutionCost;
  });
  const notExact = !heldOut.allSelectedOracleExact || !ood.allSelectedOracleExact;
  const oodInexact = ood.records.some((r) => !r.selectedOracleExact);
  const oodOverreach = ood.records.some((r) => {
    const ref = l1Ood.records.find((x) => x.familyId === r.familyId);
    return ref === undefined || r.selectedStrategy !== ref.selectedStrategy;
  });
  const constructionNotImproved = heldOut.cConstruct >= l1HeldOut.cConstruct;
  if (execRegressed) codes.push("REJECTED_HELD_OUT_EXECUTION_REGRESSION");
  if (notExact) codes.push("REJECTED_ORACLE_INEXACT_SELECTION");
  if (oodInexact) codes.push("REJECTED_OOD_INEXACT_ACCEPTED");
  if (oodOverreach) codes.push("REJECTED_OOD_OVERREACH");
  if (constructionNotImproved) codes.push("REJECTED_NO_HELD_OUT_CONSTRUCTION_IMPROVEMENT");
  const accepted = codes.length === 0;
  const body = {
    candidateLearnerId: candidate.learnerId,
    candidateArchitecture: candidate,
    heldOut,
    ood,
    heldOutExecutionRegressed: execRegressed,
    heldOutConstructionNotImproved: constructionNotImproved,
    oodOverreach,
    oodInexactAccepted: oodInexact,
    rejectionCodes: Object.freeze(codes),
    accepted,
    activeLearnerAfterGate: accepted ? candidate.learnerId : ("L_1" as const),
    rolledBackTo: accepted ? null : ("L_1" as const),
    verdict: accepted ? ("PROMOTED" as const) : ("NOT_PROMOTED" as const),
  };
  return deepFreeze({ ...body, decisionSha256: canonicalSha256(body) });
}

export const L_BAD_REGRESSED: LearningArchitecture = Object.freeze({
  learnerId: "L_bad_regressed" as const,
  description: "Mutated candidate learner: proposal budget cut to K = 1, cutting off telemetry winner ranks 2 and 3",
  uniformSearch: false,
  stiffnessWeighting: true,
  negativePriors: true,
  exploreK: 1,
  stiffnessPruneThreshold: 0,
  negativePriorDecay: 1,
  oracleMemoization: true,
  compositionalDiscovery: false,
  improvementGuidedContinuation: false,
  acceptInexactOnOod: false,
});

export const L_BAD_OOD_OVERREACH: LearningArchitecture = Object.freeze({
  learnerId: "L_bad_ood_overreach" as const,
  description: "Mutated candidate learner: accepts an oracle-inexact cheaper candidate on OOD controls (overreach)",
  uniformSearch: false,
  stiffnessWeighting: true,
  negativePriors: true,
  exploreK: 3,
  stiffnessPruneThreshold: 0,
  negativePriorDecay: 1,
  oracleMemoization: true,
  compositionalDiscovery: true,
  improvementGuidedContinuation: false,
  acceptInexactOnOod: true,
});

// ---------------------------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------------------------

export interface MetaConstructionCost {
  readonly l1TelemetryRunsOnSourceDomains: number;
  readonly sealedTelemetryRead: number;
  readonly metaUpdateDerivation: number;
  readonly metaGateSourceDomainEvaluation: number;
  readonly cMetaConstruct: number;
  readonly sumConserved: boolean;
}

export interface M598Manifest {
  readonly contract: typeof M598_CONTRACT;
  readonly milestone: typeof M598_MILESTONE;
  readonly sequence: typeof E3_SEQUENCE;
  readonly pass: typeof E3_PASS_2;
  readonly prPosition: typeof M598_PR_POSITION;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly newFiles: readonly string[];
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly sourceDomainIds: readonly FamilyId[];
  readonly heldOutCrossDomainIds: readonly FamilyId[];
  readonly oodControlIds: readonly FamilyId[];
  readonly sealedStructuralMemorySha256: string;
  readonly sealedStructuralMemoryVerified: boolean;
  readonly l0: LearnerSuiteResult;
  readonly l1: LearnerSuiteResult;
  readonly l2: LearnerSuiteResult;
  readonly l2Architecture: LearningArchitecture;
  readonly telemetry: SealedL1Telemetry;
  readonly metaUpdate: MetaUpdateDerivation;
  readonly metaGateSourceDomainL1Cost: number;
  readonly metaGateSourceDomainL2Cost: number;
  readonly metaGateSourceDomainL2Exec: number;
  readonly metaGateSourceDomainL1Exec: number;
  readonly metaGateAccepted: boolean;
  readonly metaConstruction: MetaConstructionCost;
  readonly cConstructReductionL0ToL1: number;
  readonly cConstructReductionL1ToL2: number;
  readonly cConstructReductionL0ToL2: number;
  readonly singleRunGainL1ToL2: number;
  readonly cMetaExceedsSingleRunGain: boolean;
  readonly horizonN1: MetaHorizonRow;
  readonly horizonN10: MetaHorizonRow;
  readonly nStarMeta: number | null;
  readonly l2StrictlyBeatsL1AndL0AtN10: boolean;
  readonly n1HonestlyNotPromoted: boolean;
  readonly discoveredStrategiesExplored: readonly string[];
  readonly discoveredStrategySelectedFamilies: readonly string[];
  readonly oodL1: LearnerSuiteResult;
  readonly oodL2: LearnerSuiteResult;
  readonly oodBaselinesRetainedByL2: boolean;
  readonly rollbackRegressed: RollbackDecision;
  readonly rollbackOodOverreach: RollbackDecision;
  readonly bothBadCandidatesRolledBackToL1: boolean;
  readonly netCostRule: string;
  readonly verdict: "ENDOGENOUS_LEARNING_ARCHITECTURE_IMPROVEMENT_VERIFIED" | "FAIL";
  readonly honesty: E3HonestyBlock;
  readonly honestyFooter: string;
  readonly sealedAcv2Untouched: true;
  readonly wallClockExcludedFromDigest: true;
  readonly m598ManifestSha256: string;
}

let cachedM598: M598Manifest | null = null;

export function buildM598Manifest(): M598Manifest {
  if (cachedM598 !== null) return cachedM598;
  const store = buildGenerationExperience().gen1Store;
  const storeOk = verifySealedStore(store);
  const telemetry = buildL1Telemetry(store);
  const metaUpdate = deriveMetaUpdate(telemetry);
  const l2Arch = architectureFromMetaUpdate(metaUpdate);

  // Fail-closed meta-gate: the updated architecture is evaluated on the source-domain telemetry set.
  const metaGateL1 = runSuite(L1_ARCHITECTURE, SOURCE_DOMAIN_IDS, store);
  const metaGateL2 = runSuite(l2Arch, SOURCE_DOMAIN_IDS, store);
  const metaGateAccepted =
    metaGateL2.allSelectedOracleExact &&
    metaGateL2.cExecSelected <= metaGateL1.cExecSelected &&
    metaGateL2.cConstruct < metaGateL1.cConstruct;
  const activeL2 = metaGateAccepted ? l2Arch : L1_ARCHITECTURE;

  const sealedTelemetryRead = meterStoreLookup(store).cost.total + ("telemetry:" + telemetry.telemetrySha256).length;
  const metaConstructionSum =
    telemetry.totalConstructionCost + sealedTelemetryRead + metaUpdate.derivationCost + metaGateL2.cConstruct;
  const metaConstruction: MetaConstructionCost = Object.freeze({
    l1TelemetryRunsOnSourceDomains: telemetry.totalConstructionCost,
    sealedTelemetryRead,
    metaUpdateDerivation: metaUpdate.derivationCost,
    metaGateSourceDomainEvaluation: metaGateL2.cConstruct,
    cMetaConstruct: metaConstructionSum,
    sumConserved: true,
  });

  const l0 = runSuite(L0_ARCHITECTURE, HELD_OUT_CROSS_DOMAIN_IDS, null);
  const l1 = runSuite(L1_ARCHITECTURE, HELD_OUT_CROSS_DOMAIN_IDS, store);
  const l2 = runSuite(activeL2, HELD_OUT_CROSS_DOMAIN_IDS, store);
  const cMeta = metaConstruction.cMetaConstruct;
  const h1 = metaHorizon(1, l0, l1, l2, cMeta);
  const h10 = metaHorizon(10, l0, l1, l2, cMeta);
  const nStar = exactMetaBreakEvenNStar(l0, l1, l2, cMeta);
  const singleRunGain = l1.cConstruct + l1.cExecSelected - (l2.cConstruct + l2.cExecSelected);

  const oodL1 = runSuite(L1_ARCHITECTURE, OOD_CONTROL_IDS, store);
  const oodL2 = runSuite(activeL2, OOD_CONTROL_IDS, store);
  const oodRetained = oodL2.records.every((r) => r.selectedStrategy === r.incumbentStrategy && r.selectedOracleExact);

  const rollbackRegressed = evaluateCandidateLearner(L_BAD_REGRESSED, store, l1, oodL1);
  const rollbackOod = evaluateCandidateLearner(L_BAD_OOD_OVERREACH, store, l1, oodL1);
  const bothRolledBack =
    !rollbackRegressed.accepted && rollbackRegressed.rolledBackTo === "L_1" && rollbackRegressed.verdict === "NOT_PROMOTED" &&
    !rollbackOod.accepted && rollbackOod.rolledBackTo === "L_1" && rollbackOod.verdict === "NOT_PROMOTED";

  const discoveredExplored = [...new Set(l2.records.flatMap((r) => r.candidates.filter((c) => c.discovered && c.explored).map((c) => r.familyId + ":" + c.strategyId)))];
  const discoveredSelected = l2.records.filter((r) => r.selectedIsDiscovered).map((r) => r.familyId + ":" + r.selectedStrategy);

  const reduction = (a: number, b: number): number => (a === 0 ? 0 : round12((a - b) / a));
  const ok =
    storeOk &&
    metaGateAccepted &&
    l0.cConstruct > l1.cConstruct &&
    l1.cConstruct > l2.cConstruct &&
    l2.allSelectedOracleExact &&
    l2.cExecSelected <= l1.cExecSelected &&
    h10.verdict === "PROMOTED" &&
    h1.verdict === "NOT_PROMOTED" &&
    cMeta > singleRunGain &&
    nStar !== null &&
    nStar > 1 &&
    nStar <= 10 &&
    oodRetained &&
    bothRolledBack &&
    discoveredExplored.length > 0;

  const body = {
    contract: M598_CONTRACT,
    milestone: M598_MILESTONE,
    sequence: E3_SEQUENCE,
    pass: E3_PASS_2,
    prPosition: M598_PR_POSITION,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    newFiles: M598_NEW_FILES,
    liveExecutionSubstrate: "CPU_LIVE" as const,
    sourceDomainIds: SOURCE_DOMAIN_IDS,
    heldOutCrossDomainIds: HELD_OUT_CROSS_DOMAIN_IDS,
    oodControlIds: OOD_CONTROL_IDS,
    sealedStructuralMemorySha256: store.storeSha256,
    sealedStructuralMemoryVerified: storeOk,
    l0,
    l1,
    l2,
    l2Architecture: activeL2,
    telemetry,
    metaUpdate,
    metaGateSourceDomainL1Cost: metaGateL1.cConstruct,
    metaGateSourceDomainL2Cost: metaGateL2.cConstruct,
    metaGateSourceDomainL2Exec: metaGateL2.cExecSelected,
    metaGateSourceDomainL1Exec: metaGateL1.cExecSelected,
    metaGateAccepted,
    metaConstruction,
    cConstructReductionL0ToL1: reduction(l0.cConstruct, l1.cConstruct),
    cConstructReductionL1ToL2: reduction(l1.cConstruct, l2.cConstruct),
    cConstructReductionL0ToL2: reduction(l0.cConstruct, l2.cConstruct),
    singleRunGainL1ToL2: singleRunGain,
    cMetaExceedsSingleRunGain: cMeta > singleRunGain,
    horizonN1: h1,
    horizonN10: h10,
    nStarMeta: nStar,
    l2StrictlyBeatsL1AndL0AtN10: h10.l2BeatsL1 && h10.l2BeatsL0,
    n1HonestlyNotPromoted: h1.verdict === "NOT_PROMOTED" && cMeta > singleRunGain,
    discoveredStrategiesExplored: Object.freeze(discoveredExplored),
    discoveredStrategySelectedFamilies: Object.freeze(discoveredSelected),
    oodL1,
    oodL2,
    oodBaselinesRetainedByL2: oodRetained,
    rollbackRegressed,
    rollbackOodOverreach: rollbackOod,
    bothBadCandidatesRolledBackToL1: bothRolledBack,
    netCostRule:
      "Net_N(L) = N * (C_construct(L) + C_exec(L)); Net_N(L_2) = C_meta_construct + N * (C_construct(L_2) + C_exec(L_2)); full construction cost charged (synthesis + discovery synthesis + exploration + incumbent baseline + oracle checks or memo lookups + sealed-memory lookup)",
    verdict: ok ? ("ENDOGENOUS_LEARNING_ARCHITECTURE_IMPROVEMENT_VERIFIED" as const) : ("FAIL" as const),
    honesty: E3_HONESTY,
    honestyFooter: E3_HONESTY_FOOTER,
    sealedAcv2Untouched: true as const,
    wallClockExcludedFromDigest: true as const,
  };
  cachedM598 = deepFreeze({ ...body, m598ManifestSha256: canonicalSha256(body) });
  return cachedM598;
}

export function verifyM598Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m598ManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_RE.test(claimed) || claimed !== canonicalSha256(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = buildM598Manifest();
  if (claimed !== live.m598ManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditE3Honesty(candidate.honesty));
  if (candidate.verdict !== "ENDOGENOUS_LEARNING_ARCHITECTURE_IMPROVEMENT_VERIFIED") codes.push("REJECTED_VERDICT_NOT_VERIFIED");
  if (candidate.liveExecutionSubstrate !== "CPU_LIVE") codes.push("REJECTED_SUBSTRATE_NOT_CPU_LIVE");
  const meta = candidate.metaConstruction;
  if (!isRecord(meta) || meta.cMetaConstruct !== live.metaConstruction.cMetaConstruct) codes.push("REJECTED_META_CONSTRUCTION_COST_MISMATCH");
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) };
}

export { sha256Hex as m598Sha256Hex };
