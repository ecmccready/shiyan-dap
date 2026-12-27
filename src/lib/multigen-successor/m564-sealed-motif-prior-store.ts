/**
 * M564 - Sealed motif + negative-prior experience store extracted from Generation 1 (M_0 -> M_1,
 * seed families, cold start) and Generation 2 (M_1 -> M_2, unseen held-out families), with metered
 * ledger lookup and transfer cost charged inside C_construct
 * (Pass 1, PR 2 of 5, M563-M577 Multi-Generation Unseen-Workload Successor Convergence).
 *
 * The store holds two kinds of sealed experience:
 *   verified optimization motifs  motifs of candidates that were SHA-256 oracle-exact AND strictly
 *                                 cheaper than the incumbent (wins), with the best verified strategy
 *   failure / non-win negatives   motifs of candidates rejected as not cheaper or not oracle-exact
 *                                 (losses), plus explicit non-win records for families where the
 *                                 builder retained the baseline (for example heldout-transpose)
 *
 * Two sealed snapshots are published:
 *   GEN1_STORE   experience sealed after Generation 1 only
 *   GEN2_STORE   experience sealed after Generation 1 and Generation 2
 * Each snapshot is hash-chained (SHA-256 entries) and sealed with a store SHA-256.
 *
 * Metered lookup and transfer: a guided builder must read and verify the sealed store before using
 * it. The lookup cost is charged in five-term units: memory = number of sealed records read,
 * coordination = 1 store verification, overhead = canonical characters of the store that are hashed
 * during verification plus one unit per record transferred into the ranking. Cold-start builders
 * pay zero lookup cost and explore the whole catalog.
 *
 * Guided exploration ranks candidates by motif score (100 per win - 50 per loss, summed over the
 * candidate's motifs, minus catalog index) and explores only the top GUIDED_EXPLORE_K candidates;
 * candidates skipped by prior rank or pruned by a sealed negative prior (a motif with sealed losses
 * and zero sealed wins) are recorded as SKIPPED_BY_PRIOR_RANK and never silently dropped. The
 * GEN2_STORE is sealed from the full cold-start Generation 2 exploration so every failure and
 * non-win observed on the held-out families is preserved.
 *
 * Honesty: CPU_LIVE is the sole live execution substrate; GPU/TPU NOT_AVAILABLE; Virtual Silicon
 * SIMULATION_ONLY; physical chip NOT_ESTABLISHED; customer savings UNMEASURED_UNTIL_CUSTOMER_RUN.
 */
import {
  addCosts,
  auditHonesty,
  buildM563Manifest,
  canonicalSha256,
  costOfOverhead,
  deepFreeze,
  executeStrategy,
  familySpec,
  freezeCost,
  generateFamilyWorkload,
  GEN1_FAMILY_IDS,
  GEN2_FAMILY_IDS,
  independentOracle,
  isRecord,
  MG_HONESTY_FOOTER,
  MG_SEQUENCE,
  MULTIGEN_HONESTY,
  sha256Float64,
  sha256Hex,
  stableStringify,
  sumCosts,
  ZERO_COST,
  type FamilyId,
  type FiveTermCost,
  type MotifId,
  type MultigenHonestyBlock,
  type StrategySpec,
} from "./m563-disjoint-workload-taxonomy";

export const M564_CONTRACT = "aethel.multigen-successor.m564-sealed-motif-prior-store/1" as const;
export const M564_MILESTONE = "M564" as const;
export const M564_PASS = "PASS_1_MULTIGEN_COMPOUNDING_ENGINE_CPU_LIVE" as const;
export const M564_PR_POSITION = "Pass 1, PR 2 of 5" as const;
export const M564_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/multigen-successor/m564-sealed-motif-prior-store.ts",
  "scripts/check-m564-sealed-motif-prior-store.ts",
]);

export const GUIDED_EXPLORE_K = 3 as const;

export type GuidanceMode = "COLD_START" | "GEN1_GUIDED" | "GEN2_GUIDED";
export type DeltaStatus =
  | "VERIFIED_APPLIED"
  | "VERIFIED_NOT_SELECTED"
  | "REJECTED_NOT_EXACT"
  | "REJECTED_NOT_CHEAPER"
  | "SKIPPED_BY_PRIOR_RANK";

export interface CandidateRecord {
  readonly familyId: FamilyId;
  readonly strategyId: string;
  readonly motifs: readonly MotifId[];
  readonly descriptorSha256: string;
  readonly outputSha256: string;
  readonly oracleSha256: string;
  readonly oracleExact: boolean;
  readonly executionCost: FiveTermCost;
  readonly synthesisCost: number;
  readonly oracleCheckCost: number;
  readonly rankScore: number;
  readonly explored: boolean;
  readonly status: DeltaStatus;
  readonly recordSha256: string;
}

export interface ConstructionBreakdown {
  readonly synthesis: number;
  readonly exploration: number;
  readonly oracleChecks: number;
  readonly ledgerLookup: number;
  readonly incumbentBaseline: number;
  readonly hiddenOverhead: 0;
}

export interface FamilyConstructionRecord {
  readonly familyId: FamilyId;
  readonly mode: GuidanceMode;
  readonly inputSha256: string;
  readonly incumbentStrategy: string;
  readonly selectedStrategy: string;
  readonly incumbentExecutionCost: FiveTermCost;
  readonly selectedExecutionCost: FiveTermCost;
  readonly oracleSha256: string;
  readonly incumbentOracleExact: boolean;
  readonly selectedOracleExact: boolean;
  readonly constructionCost: FiveTermCost;
  readonly constructionBreakdown: ConstructionBreakdown;
  readonly candidates: readonly CandidateRecord[];
  readonly exploredCount: number;
  readonly catalogCount: number;
  readonly verifiedHit: boolean;
  readonly baselineRetained: boolean;
  readonly recordSha256: string;
}

export interface MotifPrior {
  readonly motif: MotifId;
  readonly wins: number;
  readonly losses: number;
  readonly winFamilies: readonly string[];
  readonly lossFamilies: readonly string[];
}

export interface VerifiedWinRecord {
  readonly generation: "GEN_1" | "GEN_2";
  readonly familyId: FamilyId;
  readonly fromStrategy: string;
  readonly toStrategy: string;
  readonly motifs: readonly MotifId[];
  readonly incumbentExecutionCost: number;
  readonly selectedExecutionCost: number;
}

export interface NegativePriorRecord {
  readonly generation: "GEN_1" | "GEN_2";
  readonly familyId: FamilyId;
  readonly strategyId: string;
  readonly motifs: readonly MotifId[];
  readonly reason: "REJECTED_NOT_CHEAPER" | "REJECTED_NOT_EXACT";
}

export interface NonWinRecord {
  readonly generation: "GEN_1" | "GEN_2";
  readonly familyId: FamilyId;
  readonly retainedStrategy: string;
  readonly reason: "NO_VERIFIED_CHEAPER_CANDIDATE";
}

export type StoreScope = "GEN1_STORE" | "GEN2_STORE";

export interface StoreChainEntry {
  readonly index: number;
  readonly kind: string;
  readonly payloadSha256: string;
  readonly prevEntrySha256: string;
  readonly entrySha256: string;
}

export interface SealedMotifPriorStore {
  readonly scope: StoreScope;
  readonly sourceGenerations: readonly string[];
  readonly motifPriors: readonly MotifPrior[];
  readonly verifiedWins: readonly VerifiedWinRecord[];
  readonly negativePriors: readonly NegativePriorRecord[];
  readonly nonWins: readonly NonWinRecord[];
  readonly recordCount: number;
  readonly chain: readonly StoreChainEntry[];
  readonly chainHeadSha256: string;
  readonly storeSha256: string;
}

export const STORE_GENESIS_SHA256 = sha256Hex("m564-sealed-motif-prior-store-genesis");

export function motifScore(priors: readonly MotifPrior[], motifs: readonly MotifId[], catalogIndex: number): number {
  let score = -catalogIndex;
  for (const m of motifs) {
    const hit = priors.find((p) => p.motif === m);
    if (hit !== undefined) score += 100 * hit.wins - 50 * hit.losses;
  }
  return score;
}

export interface LookupMeter {
  readonly cost: FiveTermCost;
  readonly recordsRead: number;
  readonly verified: boolean;
}

/** Metered ledger lookup: re-verifies the sealed store (hash chain + seal) and charges the read. */
export function meterStoreLookup(store: SealedMotifPriorStore | null): LookupMeter {
  if (store === null) return { cost: ZERO_COST, recordsRead: 0, verified: true };
  const verified = verifySealedStore(store);
  const chars = stableStringify({ motifPriors: store.motifPriors, verifiedWins: store.verifiedWins, negativePriors: store.negativePriors, nonWins: store.nonWins }).length;
  const cost = freezeCost({ compute: 0, memory: store.recordCount, network: 0, coordination: 1, overhead: chars + store.recordCount });
  return { cost, recordsRead: store.recordCount, verified };
}

export function constructFamily(familyId: FamilyId, mode: GuidanceMode, store: SealedMotifPriorStore | null): FamilyConstructionRecord {
  const spec = familySpec(familyId);
  const w = generateFamilyWorkload(familyId);
  const oracle = independentOracle(w);
  const incumbent = executeStrategy(w, spec.baselineStrategy);
  const incumbentExact = sha256Float64(incumbent.output) === oracle.oracleSha256;
  if (!incumbentExact) throw new Error("M564: incumbent not oracle-exact for " + familyId);
  const guided = mode !== "COLD_START";
  if (guided && store === null) throw new Error("M564: guided mode requires a sealed store");
  const lookup = meterStoreLookup(guided ? store : null);
  if (!lookup.verified) throw new Error("M564: sealed store failed verification");
  const priors = guided && store !== null ? store.motifPriors : [];

  const ranked = spec.catalog.map((c: StrategySpec, idx: number) => ({ spec: c, idx, score: guided ? motifScore(priors, c.motifs, idx) : -idx }));
  ranked.sort((a, b) => b.score - a.score || a.idx - b.idx);
  // Negative-prior pruning: a guided builder does not spend exploration on a candidate carrying a
  // motif that has sealed losses and zero sealed wins (for example BLOCKED_OVERHEAD or STRIDED).
  const pruned = new Set<string>();
  if (guided) {
    for (const item of ranked) {
      const negative = item.spec.motifs.some((m) => {
        const hit = priors.find((p) => p.motif === m);
        return hit !== undefined && hit.losses > 0 && hit.wins === 0;
      });
      if (negative) pruned.add(item.spec.strategyId);
    }
  }
  const eligible = ranked.filter((r) => !pruned.has(r.spec.strategyId));
  const explore = new Set<string>(
    guided ? eligible.slice(0, Math.min(GUIDED_EXPLORE_K, eligible.length)).map((r) => r.spec.strategyId) : spec.catalog.map((c) => c.strategyId),
  );

  let synthesis = 0;
  let exploration: FiveTermCost = incumbent.cost;
  let oracleChecks: FiveTermCost = oracle.oracleCost;
  const candidates: CandidateRecord[] = [];
  for (const item of ranked) {
    const descriptor = "delta-A:" + familyId + ":" + spec.baselineStrategy + "->" + item.spec.strategyId;
    if (!explore.has(item.spec.strategyId)) {
      const body = {
        familyId, strategyId: item.spec.strategyId, motifs: item.spec.motifs, descriptorSha256: sha256Hex(descriptor),
        outputSha256: "", oracleSha256: oracle.oracleSha256, oracleExact: false, executionCost: ZERO_COST, synthesisCost: 0,
        oracleCheckCost: 0, rankScore: item.score, explored: false, status: "SKIPPED_BY_PRIOR_RANK" as const,
      };
      candidates.push(deepFreeze({ ...body, recordSha256: canonicalSha256(body) }));
      continue;
    }
    const sCost = descriptor.length + 1;
    synthesis += sCost;
    const executed = executeStrategy(w, item.spec.strategyId);
    const candOracle = independentOracle(w);
    const outSha = sha256Float64(executed.output);
    const exact = outSha === candOracle.oracleSha256;
    exploration = addCosts(exploration, executed.cost);
    oracleChecks = addCosts(oracleChecks, candOracle.oracleCost);
    let status: DeltaStatus;
    if (!exact) status = "REJECTED_NOT_EXACT";
    else if (executed.cost.total < incumbent.cost.total) status = "VERIFIED_NOT_SELECTED";
    else status = "REJECTED_NOT_CHEAPER";
    const body = {
      familyId, strategyId: item.spec.strategyId, motifs: item.spec.motifs, descriptorSha256: sha256Hex(descriptor),
      outputSha256: outSha, oracleSha256: candOracle.oracleSha256, oracleExact: exact, executionCost: executed.cost, synthesisCost: sCost,
      oracleCheckCost: candOracle.oracleCost.total, rankScore: item.score, explored: true, status,
    };
    candidates.push(deepFreeze({ ...body, recordSha256: canonicalSha256(body) }));
  }

  let selected = spec.baselineStrategy;
  let selectedCost = incumbent.cost;
  for (const c of candidates) {
    if (c.status === "VERIFIED_NOT_SELECTED" && c.executionCost.total < selectedCost.total) {
      selected = c.strategyId;
      selectedCost = c.executionCost;
    }
  }
  const sealedCandidates = candidates.map((c) => {
    if (c.strategyId === selected && c.status === "VERIFIED_NOT_SELECTED") {
      const { recordSha256, ...rest } = c;
      void recordSha256;
      const body = { ...rest, status: "VERIFIED_APPLIED" as const };
      return deepFreeze({ ...body, recordSha256: canonicalSha256(body) });
    }
    return c;
  });
  const selectedExec = selected === spec.baselineStrategy ? incumbent : executeStrategy(w, selected);
  const selectedExact = sha256Float64(selectedExec.output) === independentOracle(w).oracleSha256;
  const constructionCost = addCosts(addCosts(exploration, oracleChecks), addCosts(lookup.cost, costOfOverhead(synthesis)));
  const body = {
    familyId,
    mode,
    inputSha256: w.inputSha256,
    incumbentStrategy: spec.baselineStrategy,
    selectedStrategy: selected,
    incumbentExecutionCost: incumbent.cost,
    selectedExecutionCost: selectedExec.cost,
    oracleSha256: oracle.oracleSha256,
    incumbentOracleExact: incumbentExact,
    selectedOracleExact: selectedExact,
    constructionCost,
    constructionBreakdown: Object.freeze({
      synthesis,
      exploration: exploration.total,
      oracleChecks: oracleChecks.total,
      ledgerLookup: lookup.cost.total,
      incumbentBaseline: incumbent.cost.total + oracle.oracleCost.total,
      hiddenOverhead: 0 as const,
    }),
    candidates: Object.freeze(sealedCandidates),
    exploredCount: sealedCandidates.filter((c) => c.explored).length,
    catalogCount: spec.catalog.length,
    verifiedHit: selected !== spec.baselineStrategy && selectedExact,
    baselineRetained: selected === spec.baselineStrategy,
  };
  return deepFreeze({ ...body, recordSha256: canonicalSha256(body) });
}

function chainEntries(payloads: readonly Readonly<{ kind: string; payload: unknown }>[]): StoreChainEntry[] {
  const out: StoreChainEntry[] = [];
  let prev = STORE_GENESIS_SHA256;
  payloads.forEach((p, index) => {
    const payloadSha256 = canonicalSha256(p.payload);
    const entrySha256 = sha256Hex(index + ":" + p.kind + ":" + payloadSha256 + ":" + prev);
    out.push(Object.freeze({ index, kind: p.kind, payloadSha256, prevEntrySha256: prev, entrySha256 }));
    prev = entrySha256;
  });
  return out;
}

export function sealStore(
  scope: StoreScope,
  sources: readonly Readonly<{ generation: "GEN_1" | "GEN_2"; records: readonly FamilyConstructionRecord[] }>[],
): SealedMotifPriorStore {
  const wins: VerifiedWinRecord[] = [];
  const negatives: NegativePriorRecord[] = [];
  const nonWins: NonWinRecord[] = [];
  const motifMap = new Map<MotifId, { wins: number; losses: number; winFamilies: string[]; lossFamilies: string[] }>();
  const bump = (m: MotifId): { wins: number; losses: number; winFamilies: string[]; lossFamilies: string[] } => {
    let e = motifMap.get(m);
    if (e === undefined) {
      e = { wins: 0, losses: 0, winFamilies: [], lossFamilies: [] };
      motifMap.set(m, e);
    }
    return e;
  };
  for (const src of sources) {
    for (const rec of src.records) {
      if (rec.verifiedHit) {
        const chosen = rec.candidates.find((c) => c.status === "VERIFIED_APPLIED");
        const motifs = chosen === undefined ? [] : chosen.motifs;
        wins.push(Object.freeze({
          generation: src.generation, familyId: rec.familyId, fromStrategy: rec.incumbentStrategy, toStrategy: rec.selectedStrategy,
          motifs, incumbentExecutionCost: rec.incumbentExecutionCost.total, selectedExecutionCost: rec.selectedExecutionCost.total,
        }));
      } else {
        nonWins.push(Object.freeze({ generation: src.generation, familyId: rec.familyId, retainedStrategy: rec.selectedStrategy, reason: "NO_VERIFIED_CHEAPER_CANDIDATE" as const }));
      }
      for (const c of rec.candidates) {
        if (!c.explored) continue;
        if (c.status === "VERIFIED_APPLIED" || c.status === "VERIFIED_NOT_SELECTED") {
          for (const m of c.motifs) {
            const e = bump(m);
            e.wins += 1;
            if (!e.winFamilies.includes(rec.familyId)) e.winFamilies.push(rec.familyId);
          }
        } else if (c.status === "REJECTED_NOT_CHEAPER" || c.status === "REJECTED_NOT_EXACT") {
          negatives.push(Object.freeze({ generation: src.generation, familyId: rec.familyId, strategyId: c.strategyId, motifs: c.motifs, reason: c.status }));
          for (const m of c.motifs) {
            const e = bump(m);
            e.losses += 1;
            if (!e.lossFamilies.includes(rec.familyId)) e.lossFamilies.push(rec.familyId);
          }
        }
      }
    }
  }
  const motifPriors = [...motifMap.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([motif, e]) => Object.freeze({
    motif, wins: e.wins, losses: e.losses, winFamilies: Object.freeze([...e.winFamilies]), lossFamilies: Object.freeze([...e.lossFamilies]),
  }));
  const payloads = [
    ...motifPriors.map((p) => ({ kind: "MOTIF_PRIOR", payload: p as unknown })),
    ...wins.map((p) => ({ kind: "VERIFIED_WIN", payload: p as unknown })),
    ...negatives.map((p) => ({ kind: "NEGATIVE_PRIOR", payload: p as unknown })),
    ...nonWins.map((p) => ({ kind: "NON_WIN", payload: p as unknown })),
  ];
  const chain = chainEntries(payloads);
  const body = {
    scope,
    sourceGenerations: Object.freeze(sources.map((s) => s.generation as string)),
    motifPriors: Object.freeze(motifPriors),
    verifiedWins: Object.freeze(wins),
    negativePriors: Object.freeze(negatives),
    nonWins: Object.freeze(nonWins),
    recordCount: payloads.length,
    chain: Object.freeze(chain),
    chainHeadSha256: chain.length === 0 ? STORE_GENESIS_SHA256 : chain[chain.length - 1].entrySha256,
  };
  return deepFreeze({ ...body, storeSha256: canonicalSha256(body) });
}

export function verifySealedStore(store: SealedMotifPriorStore): boolean {
  const { storeSha256, ...body } = store;
  if (canonicalSha256(body) !== storeSha256) return false;
  const payloads = [
    ...store.motifPriors.map((p) => ({ kind: "MOTIF_PRIOR", payload: p as unknown })),
    ...store.verifiedWins.map((p) => ({ kind: "VERIFIED_WIN", payload: p as unknown })),
    ...store.negativePriors.map((p) => ({ kind: "NEGATIVE_PRIOR", payload: p as unknown })),
    ...store.nonWins.map((p) => ({ kind: "NON_WIN", payload: p as unknown })),
  ];
  if (payloads.length !== store.chain.length || payloads.length !== store.recordCount) return false;
  let prev = STORE_GENESIS_SHA256;
  for (let i = 0; i < payloads.length; i++) {
    const e = store.chain[i];
    if (e.index !== i || e.kind !== payloads[i].kind || e.prevEntrySha256 !== prev) return false;
    if (e.payloadSha256 !== canonicalSha256(payloads[i].payload)) return false;
    if (e.entrySha256 !== sha256Hex(i + ":" + e.kind + ":" + e.payloadSha256 + ":" + prev)) return false;
    prev = e.entrySha256;
  }
  return prev === store.chainHeadSha256;
}

// ---------------------------------------------------------------------------------------------
// Advantage accounting shared by M565-M567
// ---------------------------------------------------------------------------------------------

export type PromotionVerdict = "PROMOTED" | "NOT_PROMOTED";

export interface HorizonRow {
  readonly horizonRuns: number;
  readonly cTotal: number;
  readonly vNet: number;
  readonly successorAdvantage: number;
  readonly verdict: PromotionVerdict;
}

export function valueOf(useful: number, cost: number): number {
  return cost <= 0 ? 0 : roundSafe(useful / cost);
}

function roundSafe(x: number): number {
  const r = Math.round(x * 1e12) / 1e12;
  return r === 0 ? 0 : r;
}

export function horizonAt(n: number, usefulS: number, usefulB: number, cExecS: number, cExecB: number, cConstruct: number, oracleExact: boolean): HorizonRow {
  const cTotal = cConstruct / n + cExecS;
  const vNet = valueOf(usefulS, cTotal);
  const vB = valueOf(usefulB, cExecB);
  const adv = vB === 0 ? 0 : roundSafe((vNet - vB) / vB);
  return Object.freeze({ horizonRuns: n, cTotal: roundSafe(cTotal), vNet, successorAdvantage: adv, verdict: oracleExact && adv > 0 ? "PROMOTED" : "NOT_PROMOTED" });
}

export function exactBreakEvenNStar(usefulS: number, usefulB: number, cExecS: number, cExecB: number, cConstruct: number, oracleExact: boolean): number | null {
  if (!oracleExact || usefulS <= 0 || usefulB <= 0) return null;
  for (let n = 1; n <= 1000000; n++) {
    if (horizonAt(n, usefulS, usefulB, cExecS, cExecB, cConstruct, oracleExact).successorAdvantage > 0) return n;
  }
  return null;
}

export interface FamilyAdvantageRecord {
  readonly familyId: FamilyId;
  readonly mode: GuidanceMode;
  readonly baselineStrategy: string;
  readonly successorStrategy: string;
  readonly baselineOutputSha256: string;
  readonly successorOutputSha256: string;
  readonly oracleSha256: string;
  readonly oracleExact: boolean;
  readonly cExecBaseline: number;
  readonly cExecSuccessor: number;
  readonly cConstruct: number;
  readonly usefulBaseline: number;
  readonly usefulSuccessor: number;
  readonly vBaseline: number;
  readonly executionOnlyAdvantage: number;
  readonly breakEvenNStar: number | null;
  readonly singleRun: HorizonRow;
  readonly atN10: HorizonRow;
  readonly baselineRetained: boolean;
  readonly recordSha256: string;
}

/** Re-executes baseline and successor live on CPU_LIVE and checks both against the independent oracle. */
export function evaluateFamilyAdvantage(c: FamilyConstructionRecord): FamilyAdvantageRecord {
  const w = generateFamilyWorkload(c.familyId);
  const base = executeStrategy(w, c.incumbentStrategy);
  const succ = executeStrategy(w, c.selectedStrategy);
  const oracle = independentOracle(w);
  const bSha = sha256Float64(base.output);
  const sSha = sha256Float64(succ.output);
  const exact = bSha === oracle.oracleSha256 && sSha === oracle.oracleSha256;
  const usefulB = bSha === oracle.oracleSha256 ? 1 : 0;
  const usefulS = sSha === oracle.oracleSha256 ? 1 : 0;
  const cc = c.constructionCost.total;
  const body = {
    familyId: c.familyId,
    mode: c.mode,
    baselineStrategy: c.incumbentStrategy,
    successorStrategy: c.selectedStrategy,
    baselineOutputSha256: bSha,
    successorOutputSha256: sSha,
    oracleSha256: oracle.oracleSha256,
    oracleExact: exact,
    cExecBaseline: base.cost.total,
    cExecSuccessor: succ.cost.total,
    cConstruct: cc,
    usefulBaseline: usefulB,
    usefulSuccessor: usefulS,
    vBaseline: valueOf(usefulB, base.cost.total),
    executionOnlyAdvantage: succ.cost.total === 0 ? 0 : roundSafe(base.cost.total / succ.cost.total - 1),
    breakEvenNStar: exactBreakEvenNStar(usefulS, usefulB, succ.cost.total, base.cost.total, cc, exact),
    singleRun: horizonAt(1, usefulS, usefulB, succ.cost.total, base.cost.total, cc, exact),
    atN10: horizonAt(10, usefulS, usefulB, succ.cost.total, base.cost.total, cc, exact),
    baselineRetained: c.selectedStrategy === c.incumbentStrategy,
  };
  return deepFreeze({ ...body, recordSha256: canonicalSha256(body) });
}

export interface AggregateAdvantage {
  readonly familyCount: number;
  readonly usefulBaseline: number;
  readonly usefulSuccessor: number;
  readonly cExecBaseline: number;
  readonly cExecSuccessor: number;
  readonly cConstruct: number;
  readonly oracleExactCount: number;
  readonly executionOnlyAdvantage: number;
  readonly breakEvenNStar: number | null;
  readonly singleRun: HorizonRow;
  readonly atN10: HorizonRow;
}

export function aggregateAdvantage(rows: readonly FamilyAdvantageRecord[]): AggregateAdvantage {
  const usefulB = rows.reduce((a, r) => a + r.usefulBaseline, 0);
  const usefulS = rows.reduce((a, r) => a + r.usefulSuccessor, 0);
  const cb = rows.reduce((a, r) => a + r.cExecBaseline, 0);
  const cs = rows.reduce((a, r) => a + r.cExecSuccessor, 0);
  const cc = rows.reduce((a, r) => a + r.cConstruct, 0);
  const exactCount = rows.filter((r) => r.oracleExact).length;
  const exact = exactCount === rows.length;
  return deepFreeze({
    familyCount: rows.length,
    usefulBaseline: usefulB,
    usefulSuccessor: usefulS,
    cExecBaseline: cb,
    cExecSuccessor: cs,
    cConstruct: cc,
    oracleExactCount: exactCount,
    executionOnlyAdvantage: cs === 0 ? 0 : roundSafe(cb / cs - 1),
    breakEvenNStar: exactBreakEvenNStar(usefulS, usefulB, cs, cb, cc, exact),
    singleRun: horizonAt(1, usefulS, usefulB, cs, cb, cc, exact),
    atN10: horizonAt(10, usefulS, usefulB, cs, cb, cc, exact),
  });
}

// ---------------------------------------------------------------------------------------------
// Generation 1 and Generation 2 experience
// ---------------------------------------------------------------------------------------------

export interface GenerationExperience {
  readonly gen1ColdStart: readonly FamilyConstructionRecord[];
  readonly gen1Store: SealedMotifPriorStore;
  readonly gen2ColdStart: readonly FamilyConstructionRecord[];
  readonly gen2Guided: readonly FamilyConstructionRecord[];
  readonly gen2Store: SealedMotifPriorStore;
}

let cachedExperience: GenerationExperience | null = null;

export function buildGenerationExperience(): GenerationExperience {
  if (cachedExperience !== null) return cachedExperience;
  const gen1ColdStart = GEN1_FAMILY_IDS.map((f) => constructFamily(f, "COLD_START", null));
  const gen1Store = sealStore("GEN1_STORE", [{ generation: "GEN_1", records: gen1ColdStart }]);
  const gen2ColdStart = GEN2_FAMILY_IDS.map((f) => constructFamily(f, "COLD_START", null));
  const gen2Guided = GEN2_FAMILY_IDS.map((f) => constructFamily(f, "GEN1_GUIDED", gen1Store));
  const gen2Store = sealStore("GEN2_STORE", [
    { generation: "GEN_1", records: gen1ColdStart },
    { generation: "GEN_2", records: gen2ColdStart },
  ]);
  cachedExperience = deepFreeze({ gen1ColdStart, gen1Store, gen2ColdStart, gen2Guided, gen2Store });
  return cachedExperience;
}

export interface ArmSummary {
  readonly mode: GuidanceMode;
  readonly cConstruct: number;
  readonly ledgerLookup: number;
  readonly exploredCandidates: number;
  readonly verifiedHits: number;
  readonly verifiedHitRate: number;
}

export function summarizeArm(mode: GuidanceMode, records: readonly FamilyConstructionRecord[]): ArmSummary {
  const hits = records.filter((r) => r.verifiedHit).length;
  return Object.freeze({
    mode,
    cConstruct: sumCosts(records.map((r) => r.constructionCost)).total,
    ledgerLookup: records.reduce((a, r) => a + r.constructionBreakdown.ledgerLookup, 0),
    exploredCandidates: records.reduce((a, r) => a + r.exploredCount, 0),
    verifiedHits: hits,
    verifiedHitRate: records.length === 0 ? 0 : roundSafe(hits / records.length),
  });
}

export interface M564Manifest {
  readonly contract: typeof M564_CONTRACT;
  readonly milestone: typeof M564_MILESTONE;
  readonly sequence: typeof MG_SEQUENCE;
  readonly pass: typeof M564_PASS;
  readonly prPosition: typeof M564_PR_POSITION;
  readonly m563ManifestSha256: string;
  readonly taxonomyDisjoint: boolean;
  readonly guidedExploreK: number;
  readonly gen1ColdStart: readonly FamilyConstructionRecord[];
  readonly gen1Advantage: readonly FamilyAdvantageRecord[];
  readonly gen1Aggregate: AggregateAdvantage;
  readonly gen1Store: SealedMotifPriorStore;
  readonly gen2ColdStart: readonly FamilyConstructionRecord[];
  readonly gen2Guided: readonly FamilyConstructionRecord[];
  readonly gen2ColdArm: ArmSummary;
  readonly gen2GuidedArm: ArmSummary;
  readonly gen2GuidedAdvantage: readonly FamilyAdvantageRecord[];
  readonly gen2GuidedAggregate: AggregateAdvantage;
  readonly gen2Store: SealedMotifPriorStore;
  readonly lookupMetering: readonly Readonly<{ scope: StoreScope; recordsRead: number; lookupCost: FiveTermCost; verified: boolean }>[];
  readonly storesVerified: boolean;
  readonly negativePriorsSealed: number;
  readonly nonWinsSealed: number;
  readonly honesty: MultigenHonestyBlock;
  readonly honestyFooter: string;
  readonly m564ManifestSha256: string;
}

let cachedM564: M564Manifest | null = null;

export function buildM564Manifest(): M564Manifest {
  if (cachedM564 !== null) return cachedM564;
  const m563 = buildM563Manifest();
  const exp = buildGenerationExperience();
  const gen1Advantage = exp.gen1ColdStart.map((c) => evaluateFamilyAdvantage(c));
  const gen2GuidedAdvantage = exp.gen2Guided.map((c) => evaluateFamilyAdvantage(c));
  const l1 = meterStoreLookup(exp.gen1Store);
  const l2 = meterStoreLookup(exp.gen2Store);
  const body = {
    contract: M564_CONTRACT,
    milestone: M564_MILESTONE,
    sequence: MG_SEQUENCE,
    pass: M564_PASS,
    prPosition: M564_PR_POSITION,
    m563ManifestSha256: m563.m563ManifestSha256,
    taxonomyDisjoint: m563.disjointnessProof.disjoint,
    guidedExploreK: GUIDED_EXPLORE_K,
    gen1ColdStart: exp.gen1ColdStart,
    gen1Advantage: Object.freeze(gen1Advantage),
    gen1Aggregate: aggregateAdvantage(gen1Advantage),
    gen1Store: exp.gen1Store,
    gen2ColdStart: exp.gen2ColdStart,
    gen2Guided: exp.gen2Guided,
    gen2ColdArm: summarizeArm("COLD_START", exp.gen2ColdStart),
    gen2GuidedArm: summarizeArm("GEN1_GUIDED", exp.gen2Guided),
    gen2GuidedAdvantage: Object.freeze(gen2GuidedAdvantage),
    gen2GuidedAggregate: aggregateAdvantage(gen2GuidedAdvantage),
    gen2Store: exp.gen2Store,
    lookupMetering: Object.freeze([
      Object.freeze({ scope: "GEN1_STORE" as const, recordsRead: l1.recordsRead, lookupCost: l1.cost, verified: l1.verified }),
      Object.freeze({ scope: "GEN2_STORE" as const, recordsRead: l2.recordsRead, lookupCost: l2.cost, verified: l2.verified }),
    ]),
    storesVerified: verifySealedStore(exp.gen1Store) && verifySealedStore(exp.gen2Store),
    negativePriorsSealed: exp.gen2Store.negativePriors.length,
    nonWinsSealed: exp.gen2Store.nonWins.length,
    honesty: MULTIGEN_HONESTY,
    honestyFooter: MG_HONESTY_FOOTER,
  };
  cachedM564 = deepFreeze({ ...body, m564ManifestSha256: canonicalSha256(body) });
  return cachedM564;
}

export function verifyM564Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  const codes: string[] = [];
  const { m564ManifestSha256, ...rest } = candidate;
  if (typeof m564ManifestSha256 !== "string" || canonicalSha256(rest) !== m564ManifestSha256) codes.push("MANIFEST_SEAL_MISMATCH");
  if (m564ManifestSha256 !== buildM564Manifest().m564ManifestSha256) codes.push("LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditHonesty(candidate.honesty));
  if (candidate.storesVerified !== true) codes.push("STORE_NOT_VERIFIED");
  if (candidate.m563ManifestSha256 !== buildM563Manifest().m563ManifestSha256) codes.push("M563_BINDING_MISMATCH");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
