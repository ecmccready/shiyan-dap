import {
  SMP_CLASS_IDS,
  STRATEGY_CATALOG,
  M0_STRATEGIES,
  generateWorkload,
  executeStrategy,
  independentOracle,
  sha256Float64,
  sha256Hex,
  totalCost,
  stableStringify,
  canonicalSha256,
  deepFreeze,
  round12,
  type SmpWorkload,
  type SmpClassId,
} from "@/lib/successor-machine-proof/m547-workload-and-m0-generator";

/**
 * M573 - Multi-Generation Unseen-Workload Successor Convergence Card.
 * Pass 3, PR 1 of 5 in the M563-M577 Multi-Generation Unseen-Workload Successor sequence.
 *
 * Self-contained against origin/main: the multi-generation proof is computed live on
 * CPU_LIVE from the merged M547 deterministic workload generator, CPU_LIVE kernels,
 * strategy catalog, and independent SHA-256 oracles. It does not import any
 * M562-M572 module (M562 is open in #585; Passes 1 and 2 run in parallel).
 *
 *   Gen-1 (seed, cold start): four seed families from M_0 incumbents. Every catalog
 *     candidate is executed and oracle-checked. Verified motifs are sealed, keyed by
 *     (class, incumbent).
 *   Gen-2 (unseen, held-out inputs): four unseen families from M_0 incumbents plus
 *     three unseen families from alternate incumbents. Gen-1-guided construction
 *     looks up the sealed motif (lookup cost charged), re-verifies it on the unseen
 *     input, and falls back to cold search on a prior miss. Newly verified motifs and
 *     non-win (rejected) candidates are sealed.
 *   Gen-3 (compositional unseen inputs): fresh inputs that compose seed incumbents
 *     with alternate incumbents. Three arms on the same families: Cold-Start,
 *     Gen-1-Guided, Gen-2-Guided.
 *   OOD control: already-optimal incumbents on fresh inputs; the baseline is retained
 *     and the non-win stays visible as NOT_PROMOTED.
 *
 * Every counted output is SHA-256 exact against the independent oracle. Construction
 * cost charges synthesis, incumbent and candidate exploration, oracle checks, and
 * sealed-prior lookup, with zero hidden overhead.
 */

export const M573_MILESTONE = "M573" as const;
export const M573_CONTRACT = "aethel.multigen-successor.m573-multigen-convergence-card/1" as const;
export const MULTIGEN_ADVANTAGE_EQUATION =
  "Successor Advantage = (V(M_next) - V(M_prev)) / V(M_prev)" as const;
export const MULTIGEN_FULL_COST_EQUATION =
  "V_full(M_next, N) = N * U(M_next) / (C_construct + N * C_exec(M_next))" as const;
export const MULTIGEN_CONSTRUCTION_EQUATION =
  "C_construct = synthesis + exploration + oracle checks + sealed-prior lookup" as const;

export const MULTIGEN_HONESTY_FOOTER =
  'Profile A CPU_LIVE · Profile B SIMULATION_ONLY (canOverrideCpuGate: false) · Profile C NOT_ESTABLISHED · CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export type GenerationId = "GEN_1_SEED" | "GEN_2_UNSEEN" | "GEN_3_COMPOSITIONAL_UNSEEN" | "OOD_CONTROL";
export type ArmId = "COLD_START" | "GEN_1_GUIDED" | "GEN_2_GUIDED";
export type LookupOutcome =
  | "COLD_START"
  | "MOTIF_HIT"
  | "SEALED_INCUMBENT_OPTIMAL_CONFIRMED"
  | "MOTIF_MISS_FALLBACK"
  | "PRIOR_MISS_FALLBACK_COLD";
export type PromotionVerdict = "PROMOTED" | "NOT_PROMOTED";

export interface SealedPrior {
  readonly key: string;
  readonly classId: SmpClassId;
  readonly incumbent: string;
  readonly motif: string;
  readonly negative: readonly string[];
  readonly sealedBy: "GEN_1_SEED" | "GEN_2_UNSEEN";
}

export interface FamilySpec {
  readonly familyId: string;
  readonly generation: GenerationId;
  readonly classId: SmpClassId;
  readonly incumbent: string;
  readonly seedLabel: string;
  readonly inputSha256: string;
}

export interface FamilyConstructionRecord {
  readonly familyId: string;
  readonly generation: GenerationId;
  readonly arm: ArmId;
  readonly classId: SmpClassId;
  readonly incumbent: string;
  readonly selected: string;
  readonly inputSha256: string;
  readonly lookupOutcome: LookupOutcome;
  readonly evaluatedCandidates: readonly string[];
  readonly skippedByNegativePrior: readonly string[];
  readonly rejectedCandidates: readonly string[];
  readonly baselineCost: number;
  readonly selectedCost: number;
  readonly baselineOracleExact: boolean;
  readonly selectedOracleExact: boolean;
  readonly synthesisCost: number;
  readonly explorationCost: number;
  readonly oracleCheckCost: number;
  readonly lookupCost: number;
  readonly cConstruct: number;
  readonly baselineRetained: boolean;
  readonly recordSha256: string;
}

export interface HorizonRow {
  readonly runs: number;
  readonly fullCostSuccessorAdvantage: number;
  readonly verdict: PromotionVerdict;
}

export interface ArmSummary {
  readonly generation: GenerationId;
  readonly arm: ArmId;
  readonly familyCount: number;
  readonly families: readonly FamilyConstructionRecord[];
  readonly cConstruct: number;
  readonly cExecBaseline: number;
  readonly cExecSuccessor: number;
  readonly usefulBaseline: number;
  readonly usefulSuccessor: number;
  readonly vBaseline: number;
  readonly vSuccessorExecutionOnly: number;
  readonly executionOnlySuccessorAdvantage: number;
  readonly singleRunFullCostSuccessorAdvantage: number;
  readonly singleRunVerdict: PromotionVerdict;
  readonly breakEvenRunsNStar: number | null;
  readonly horizons: readonly HorizonRow[];
  readonly allOracleExact: boolean;
  readonly motifHits: number;
  readonly priorMisses: number;
  readonly summarySha256: string;
}

export interface DisjointnessAudit {
  readonly familyCount: number;
  readonly distinctInputCount: number;
  readonly allInputsDisjoint: boolean;
  readonly inputSha256ByFamily: readonly { readonly familyId: string; readonly inputSha256: string }[];
}

export interface MultiGenConvergenceProof {
  readonly contract: typeof M573_CONTRACT;
  readonly milestone: typeof M573_MILESTONE;
  readonly substrate: "CPU_LIVE";
  readonly advantageEquation: typeof MULTIGEN_ADVANTAGE_EQUATION;
  readonly fullCostEquation: typeof MULTIGEN_FULL_COST_EQUATION;
  readonly constructionEquation: typeof MULTIGEN_CONSTRUCTION_EQUATION;
  readonly families: readonly FamilySpec[];
  readonly disjointness: DisjointnessAudit;
  readonly gen1: ArmSummary;
  readonly gen2Cold: ArmSummary;
  readonly gen2Guided: ArmSummary;
  readonly gen3Cold: ArmSummary;
  readonly gen3Gen1Guided: ArmSummary;
  readonly gen3Gen2Guided: ArmSummary;
  readonly oodCold: ArmSummary;
  readonly oodGuided: ArmSummary;
  readonly priorsAfterGen1: readonly SealedPrior[];
  readonly priorsAfterGen2: readonly SealedPrior[];
  readonly gen3ConstructionDecay: {
    readonly coldToGen1Guided: number;
    readonly coldToGen2Guided: number;
    readonly gen1GuidedToGen2Guided: number;
  };
  readonly gen3BreakEvenCompression: {
    readonly coldNStar: number | null;
    readonly gen1GuidedNStar: number | null;
    readonly gen2GuidedNStar: number | null;
  };
  readonly oodNonWinPreserved: boolean;
  readonly honestyFooter: typeof MULTIGEN_HONESTY_FOOTER;
  readonly proofSha256: string;
}

// ---------------------------------------------------------------------------------------------
// Deterministic unseen inputs (same shapes as M547, fresh seeds, cryptographically disjoint)
// ---------------------------------------------------------------------------------------------

function lcgStream(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s >>> 8;
  };
}

export function unseenVariant(classId: SmpClassId, seed: number): SmpWorkload {
  const base = generateWorkload(classId);
  const next = lcgStream(seed);
  if (base.classId === "matrix-mult") {
    const a = new Float64Array(base.a.length);
    const b = new Float64Array(base.b.length);
    for (let i = 0; i < a.length; i++) a[i] = (next() % 15) - 7;
    for (let i = 0; i < b.length; i++) b[i] = (next() % 13) - 6;
    return { ...base, a, b };
  }
  if (base.classId === "memory-hierarchy") {
    const data = new Float64Array(base.data.length);
    for (let i = 0; i < data.length; i++) data[i] = next() % 97;
    return { ...base, data };
  }
  if (base.classId === "interconnect-network") {
    const buffers = base.buffers.map((x) => {
      const c = new Float64Array(x.length);
      for (let i = 0; i < c.length; i++) c[i] = next() % 101;
      return c;
    });
    return { ...base, buffers };
  }
  const tokens = new Float64Array(base.tokens.length);
  for (let i = 0; i < tokens.length; i++) tokens[i] = (next() % 7) - 3;
  const weights = new Float64Array(base.weights.length);
  for (let i = 0; i < weights.length; i++) weights[i] = (next() % 5) - 2;
  return { ...base, tokens, weights };
}

export function inputSha256Of(w: SmpWorkload): string {
  if (w.classId === "matrix-mult") return sha256Hex(sha256Float64(w.a) + sha256Float64(w.b));
  if (w.classId === "memory-hierarchy") return sha256Float64(w.data);
  if (w.classId === "interconnect-network") return sha256Hex(w.buffers.map((b) => sha256Float64(b)).join(""));
  return sha256Hex(sha256Float64(w.tokens) + sha256Float64(w.weights));
}

const GEN2_SEED = 0x2b2b2b2b;
const GEN2_ALT_SEED = 0x2c2c2c2c;
const GEN3_SEED = 0x3c3c3c3c;
const GEN3_ALT_SEED = 0x3d3d3d3d;
const OOD_SEED = 0x4d4d4d4d;

/** Alternate incumbents: a mid-catalog starting strategy that Gen-1 never sealed a motif for. */
export const ALTERNATE_INCUMBENTS: Readonly<Partial<Record<SmpClassId, string>>> = Object.freeze({
  "matrix-mult": "mm-ijk-inner-k",
  "memory-hierarchy": "mem-blocked-16",
  "interconnect-network": "ring-chunk-16",
});

interface InternalFamily extends FamilySpec {
  readonly workload: SmpWorkload;
}

function family(
  familyId: string,
  generation: GenerationId,
  classId: SmpClassId,
  incumbent: string,
  seedLabel: string,
  workload: SmpWorkload,
): InternalFamily {
  return { familyId, generation, classId, incumbent, seedLabel, inputSha256: inputSha256Of(workload), workload };
}

function buildFamilies(bestByClass: Readonly<Record<string, string>> | null): {
  gen1: InternalFamily[];
  gen2: InternalFamily[];
  gen3: InternalFamily[];
  ood: InternalFamily[];
} {
  const altClasses = SMP_CLASS_IDS.filter((c) => ALTERNATE_INCUMBENTS[c] !== undefined);
  const gen1 = SMP_CLASS_IDS.map((c) =>
    family("gen1-seed-" + c, "GEN_1_SEED", c, M0_STRATEGIES[c], "M547_WORKLOAD_SEED", generateWorkload(c)),
  );
  const gen2 = [
    ...SMP_CLASS_IDS.map((c) =>
      family("gen2-unseen-" + c, "GEN_2_UNSEEN", c, M0_STRATEGIES[c], "0x2b2b2b2b", unseenVariant(c, GEN2_SEED ^ c.length)),
    ),
    ...altClasses.map((c) =>
      family(
        "gen2-unseen-alt-" + c,
        "GEN_2_UNSEEN",
        c,
        ALTERNATE_INCUMBENTS[c] ?? M0_STRATEGIES[c],
        "0x2c2c2c2c",
        unseenVariant(c, GEN2_ALT_SEED ^ c.length),
      ),
    ),
  ];
  const gen3 = [
    ...SMP_CLASS_IDS.map((c) =>
      family(
        "gen3-compositional-" + c,
        "GEN_3_COMPOSITIONAL_UNSEEN",
        c,
        M0_STRATEGIES[c],
        "0x3c3c3c3c",
        unseenVariant(c, GEN3_SEED ^ c.length),
      ),
    ),
    ...altClasses.map((c) =>
      family(
        "gen3-compositional-alt-" + c,
        "GEN_3_COMPOSITIONAL_UNSEEN",
        c,
        ALTERNATE_INCUMBENTS[c] ?? M0_STRATEGIES[c],
        "0x3d3d3d3d",
        unseenVariant(c, GEN3_ALT_SEED ^ c.length),
      ),
    ),
  ];
  const ood = SMP_CLASS_IDS.map((c) =>
    family(
      "ood-already-optimal-" + c,
      "OOD_CONTROL",
      c,
      bestByClass === null ? M0_STRATEGIES[c] : bestByClass[c],
      "0x4d4d4d4d",
      unseenVariant(c, OOD_SEED ^ c.length),
    ),
  );
  return { gen1, gen2, gen3, ood };
}

// ---------------------------------------------------------------------------------------------
// Construction with full cost accounting
// ---------------------------------------------------------------------------------------------

interface RunOutcome {
  readonly cost: number;
  readonly exact: boolean;
  readonly oracleCost: number;
}

function runOnCpuLive(w: SmpWorkload, strategy: string): RunOutcome {
  const res = executeStrategy(w, strategy);
  const oracle = independentOracle(w);
  return {
    cost: totalCost(res.cost),
    exact: sha256Float64(res.output) === oracle.oracleSha256,
    oracleCost: totalCost(oracle.oracleCost),
  };
}

export function priorKey(classId: string, incumbent: string): string {
  return classId + "|" + incumbent;
}

type PriorMap = Readonly<Record<string, SealedPrior>>;

function constructFamily(f: InternalFamily, arm: ArmId, priors: PriorMap | null): FamilyConstructionRecord {
  const c = f.classId;
  const inc = f.incumbent;
  let synthesis = 0;
  let exploration = 0;
  let oracleChecks = 0;
  let lookup = 0;
  const base = runOnCpuLive(f.workload, inc);
  exploration += base.cost;
  oracleChecks += base.oracleCost;
  const evaluated: string[] = [];
  const skipped: string[] = [];
  const rejected: string[] = [];
  const verified: { s: string; cost: number }[] = [];
  let outcome: LookupOutcome = "COLD_START";

  const evaluateCandidate = (s: string): RunOutcome => {
    synthesis += stableStringify({ familyId: f.familyId, classId: c, fromStrategy: inc, toStrategy: s }).length + 1;
    const r = runOnCpuLive(f.workload, s);
    exploration += r.cost;
    oracleChecks += r.oracleCost;
    evaluated.push(s);
    if (r.exact && r.cost < base.cost) verified.push({ s, cost: r.cost });
    else rejected.push(s);
    return r;
  };
  const searchRest = (exclude: readonly string[], negative: readonly string[]): void => {
    for (const s of STRATEGY_CATALOG[c]) {
      if (s === inc || exclude.includes(s)) continue;
      if (negative.includes(s)) {
        skipped.push(s);
        continue;
      }
      evaluateCandidate(s);
    }
  };

  if (priors === null) {
    searchRest([], []);
  } else {
    const p = priors[priorKey(c, inc)];
    if (p === undefined) {
      lookup = stableStringify({ key: priorKey(c, inc), miss: true }).length + 1;
      outcome = "PRIOR_MISS_FALLBACK_COLD";
      searchRest([], []);
    } else {
      lookup = stableStringify({ key: p.key, motif: p.motif, negative: p.negative }).length + 1;
      if (p.motif === inc) {
        outcome = "SEALED_INCUMBENT_OPTIMAL_CONFIRMED";
      } else {
        const r = evaluateCandidate(p.motif);
        if (r.exact && r.cost < base.cost) outcome = "MOTIF_HIT";
        else {
          outcome = "MOTIF_MISS_FALLBACK";
          searchRest([p.motif], p.negative);
        }
      }
    }
  }

  let best: { s: string; cost: number } | null = null;
  for (const v of verified) {
    if (best === null || v.cost < best.cost || (v.cost === best.cost && v.s < best.s)) best = v;
  }
  const selected = best === null ? inc : best.s;
  const sel = best === null ? base : runOnCpuLive(f.workload, selected);
  const body = {
    familyId: f.familyId,
    generation: f.generation,
    arm,
    classId: c,
    incumbent: inc,
    selected,
    inputSha256: f.inputSha256,
    lookupOutcome: outcome,
    evaluatedCandidates: evaluated,
    skippedByNegativePrior: skipped,
    rejectedCandidates: rejected,
    baselineCost: base.cost,
    selectedCost: sel.cost,
    baselineOracleExact: base.exact,
    selectedOracleExact: sel.exact,
    synthesisCost: synthesis,
    explorationCost: exploration,
    oracleCheckCost: oracleChecks,
    lookupCost: lookup,
    cConstruct: synthesis + exploration + oracleChecks + lookup,
    baselineRetained: best === null,
  };
  return deepFreeze({ ...body, recordSha256: canonicalSha256(body) });
}

export const HORIZON_RUNS = Object.freeze([1, 5, 10, 50] as const);

function summarize(generation: GenerationId, arm: ArmId, rows: readonly FamilyConstructionRecord[]): ArmSummary {
  const usefulBaseline = rows.reduce((a, r) => a + (r.baselineOracleExact ? 1 : 0), 0);
  const usefulSuccessor = rows.reduce((a, r) => a + (r.selectedOracleExact ? 1 : 0), 0);
  const cExecBaseline = rows.reduce((a, r) => a + r.baselineCost, 0);
  const cExecSuccessor = rows.reduce((a, r) => a + r.selectedCost, 0);
  const cConstruct = rows.reduce((a, r) => a + r.cConstruct, 0);
  const vBaseline = usefulBaseline / cExecBaseline;
  const vSuccessor = usefulSuccessor / cExecSuccessor;
  const full = (n: number): number => (n * usefulSuccessor) / (cConstruct + n * cExecSuccessor);
  const adv = (n: number): number => (full(n) - vBaseline) / vBaseline;
  let nStar: number | null = null;
  if (vSuccessor > vBaseline) {
    nStar = 1;
    while (full(nStar) <= vBaseline) nStar += 1;
  }
  const horizons: HorizonRow[] = HORIZON_RUNS.map((n) =>
    deepFreeze({
      runs: n,
      fullCostSuccessorAdvantage: round12(adv(n)),
      verdict: adv(n) > 0 ? ("PROMOTED" as const) : ("NOT_PROMOTED" as const),
    }),
  );
  const body = {
    generation,
    arm,
    familyCount: rows.length,
    families: rows,
    cConstruct,
    cExecBaseline,
    cExecSuccessor,
    usefulBaseline,
    usefulSuccessor,
    vBaseline: round12(vBaseline),
    vSuccessorExecutionOnly: round12(vSuccessor),
    executionOnlySuccessorAdvantage: round12((vSuccessor - vBaseline) / vBaseline),
    singleRunFullCostSuccessorAdvantage: round12(adv(1)),
    singleRunVerdict: adv(1) > 0 ? ("PROMOTED" as const) : ("NOT_PROMOTED" as const),
    breakEvenRunsNStar: nStar,
    horizons,
    allOracleExact: rows.every((r) => r.baselineOracleExact && r.selectedOracleExact),
    motifHits: rows.filter((r) => r.lookupOutcome === "MOTIF_HIT" || r.lookupOutcome === "SEALED_INCUMBENT_OPTIMAL_CONFIRMED").length,
    priorMisses: rows.filter((r) => r.lookupOutcome === "PRIOR_MISS_FALLBACK_COLD" || r.lookupOutcome === "MOTIF_MISS_FALLBACK").length,
  };
  return deepFreeze({ ...body, summarySha256: canonicalSha256(body) });
}

function sealPriors(
  previous: PriorMap,
  rows: readonly FamilyConstructionRecord[],
  sealedBy: SealedPrior["sealedBy"],
): PriorMap {
  const out: Record<string, SealedPrior> = { ...previous };
  for (const r of rows) {
    const k = priorKey(r.classId, r.incumbent);
    const old = out[k];
    const negative = [...new Set([...(old?.negative ?? []), ...r.rejectedCandidates])].sort();
    out[k] = deepFreeze({ key: k, classId: r.classId, incumbent: r.incumbent, motif: r.selected, negative, sealedBy: old?.sealedBy ?? sealedBy });
  }
  return deepFreeze(out);
}

function sortedPriors(p: PriorMap): SealedPrior[] {
  return Object.keys(p)
    .sort()
    .map((k) => p[k]);
}

export function buildMultiGenConvergenceProofUncached(): MultiGenConvergenceProof {
  const seedFams = buildFamilies(null);
  const gen1Rows = seedFams.gen1.map((f) => constructFamily(f, "COLD_START", null));
  const bestByClass: Record<string, string> = {};
  for (const r of gen1Rows) bestByClass[r.classId] = r.selected;
  const fams = buildFamilies(bestByClass);

  const priors1 = sealPriors({}, gen1Rows, "GEN_1_SEED");
  const gen2ColdRows = fams.gen2.map((f) => constructFamily(f, "COLD_START", null));
  const gen2GuidedRows = fams.gen2.map((f) => constructFamily(f, "GEN_1_GUIDED", priors1));
  const priors2 = sealPriors(priors1, gen2GuidedRows, "GEN_2_UNSEEN");
  const gen3ColdRows = fams.gen3.map((f) => constructFamily(f, "COLD_START", null));
  const gen3G1Rows = fams.gen3.map((f) => constructFamily(f, "GEN_1_GUIDED", priors1));
  const gen3G2Rows = fams.gen3.map((f) => constructFamily(f, "GEN_2_GUIDED", priors2));
  const oodColdRows = fams.ood.map((f) => constructFamily(f, "COLD_START", null));
  const oodGuidedRows = fams.ood.map((f) => constructFamily(f, "GEN_2_GUIDED", priors2));

  const all = [...fams.gen1, ...fams.gen2, ...fams.gen3, ...fams.ood];
  const distinct = new Set(all.map((f) => f.inputSha256)).size;
  const disjointness: DisjointnessAudit = deepFreeze({
    familyCount: all.length,
    distinctInputCount: distinct,
    allInputsDisjoint: distinct === all.length,
    inputSha256ByFamily: all.map((f) => ({ familyId: f.familyId, inputSha256: f.inputSha256 })),
  });

  const strip = (f: InternalFamily): FamilySpec => ({
    familyId: f.familyId,
    generation: f.generation,
    classId: f.classId,
    incumbent: f.incumbent,
    seedLabel: f.seedLabel,
    inputSha256: f.inputSha256,
  });

  const gen1 = summarize("GEN_1_SEED", "COLD_START", gen1Rows);
  const gen3Cold = summarize("GEN_3_COMPOSITIONAL_UNSEEN", "COLD_START", gen3ColdRows);
  const gen3Gen1Guided = summarize("GEN_3_COMPOSITIONAL_UNSEEN", "GEN_1_GUIDED", gen3G1Rows);
  const gen3Gen2Guided = summarize("GEN_3_COMPOSITIONAL_UNSEEN", "GEN_2_GUIDED", gen3G2Rows);
  const oodCold = summarize("OOD_CONTROL", "COLD_START", oodColdRows);
  const oodGuided = summarize("OOD_CONTROL", "GEN_2_GUIDED", oodGuidedRows);
  const decay = (from: number, to: number): number => round12((from - to) / from);

  const body = {
    contract: M573_CONTRACT,
    milestone: M573_MILESTONE,
    substrate: "CPU_LIVE" as const,
    advantageEquation: MULTIGEN_ADVANTAGE_EQUATION,
    fullCostEquation: MULTIGEN_FULL_COST_EQUATION,
    constructionEquation: MULTIGEN_CONSTRUCTION_EQUATION,
    families: all.map(strip),
    disjointness,
    gen1,
    gen2Cold: summarize("GEN_2_UNSEEN", "COLD_START", gen2ColdRows),
    gen2Guided: summarize("GEN_2_UNSEEN", "GEN_1_GUIDED", gen2GuidedRows),
    gen3Cold,
    gen3Gen1Guided,
    gen3Gen2Guided,
    oodCold,
    oodGuided,
    priorsAfterGen1: sortedPriors(priors1),
    priorsAfterGen2: sortedPriors(priors2),
    gen3ConstructionDecay: {
      coldToGen1Guided: decay(gen3Cold.cConstruct, gen3Gen1Guided.cConstruct),
      coldToGen2Guided: decay(gen3Cold.cConstruct, gen3Gen2Guided.cConstruct),
      gen1GuidedToGen2Guided: decay(gen3Gen1Guided.cConstruct, gen3Gen2Guided.cConstruct),
    },
    gen3BreakEvenCompression: {
      coldNStar: gen3Cold.breakEvenRunsNStar,
      gen1GuidedNStar: gen3Gen1Guided.breakEvenRunsNStar,
      gen2GuidedNStar: gen3Gen2Guided.breakEvenRunsNStar,
    },
    oodNonWinPreserved:
      oodCold.singleRunVerdict === "NOT_PROMOTED" &&
      oodGuided.singleRunVerdict === "NOT_PROMOTED" &&
      oodGuided.families.every((r) => r.baselineRetained) &&
      oodGuided.breakEvenRunsNStar === null,
    honestyFooter: MULTIGEN_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, proofSha256: canonicalSha256(body) });
}

let cachedProof: MultiGenConvergenceProof | null = null;

export function buildMultiGenConvergenceProof(): MultiGenConvergenceProof {
  if (cachedProof === null) cachedProof = buildMultiGenConvergenceProofUncached();
  return cachedProof;
}

// ---------------------------------------------------------------------------------------------
// Presentation
// ---------------------------------------------------------------------------------------------

export function formatSignedPercent(x: number): string {
  const pct = x * 100;
  return (pct > 0 ? "+" : "") + pct.toFixed(2) + "%";
}

export function formatInt(x: number): string {
  return Math.round(x).toLocaleString("en-US");
}

export function formatNStar(n: number | null): string {
  return n === null ? "never" : String(n) + (n === 1 ? " run" : " runs");
}

export function shortHash(hash: string): string {
  return hash.slice(0, 12) + "…" + hash.slice(-6);
}

const ARM_LABEL: Readonly<Record<ArmId, string>> = Object.freeze({
  COLD_START: "Cold start",
  GEN_1_GUIDED: "Gen-1 guided",
  GEN_2_GUIDED: "Gen-2 guided",
});

export interface MultiGenConvergenceCardProps {
  readonly proof?: MultiGenConvergenceProof;
}

export function MultiGenConvergenceCard({ proof }: MultiGenConvergenceCardProps) {
  const p = proof ?? buildMultiGenConvergenceProof();
  const arms: readonly ArmSummary[] = [p.gen3Cold, p.gen3Gen1Guided, p.gen3Gen2Guided];
  const trajectory: readonly { readonly label: string; readonly detail: string; readonly s: ArmSummary }[] = [
    { label: "Gen-1 · seed", detail: "Cold start from M_0 incumbents; verified motifs sealed.", s: p.gen1 },
    { label: "Gen-2 · unseen", detail: "Held-out inputs; Gen-1 motifs reused, new motifs sealed.", s: p.gen2Guided },
    { label: "Gen-3 · compositional unseen", detail: "Fresh inputs; guided by Gen-2 sealed experience.", s: p.gen3Gen2Guided },
  ];
  return (
    <section
      aria-label="Multi-generation unseen-workload successor convergence"
      data-multigen-convergence-card={M573_MILESTONE}
      data-multigen-proof-sha256={p.proofSha256}
      className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2dd4bf]">
            Multi-generation successor convergence · Compute / Silicon
          </p>
          <h2 className="text-xl font-semibold tracking-tight text-[#f3f5f8] sm:text-2xl">
            Does sealed experience make the next successor cheaper to build?
          </h2>
          <p className="text-sm leading-relaxed text-[#b6c0ce]">
            Three generations run live on CPU_LIVE. Gen-1 learns on seed workloads, Gen-2 transfers to unseen
            inputs, and Gen-3 faces fresh compositional inputs under three arms. Every candidate execution,
            oracle check, and sealed-prior lookup is charged before any advantage is claimed.
          </p>
        </div>
        <span
          data-multigen-single-run-verdict={p.gen3Gen2Guided.singleRunVerdict}
          className="rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 font-mono text-[10px] tracking-[0.06em] text-amber-300"
        >
          {p.gen3Gen2Guided.singleRunVerdict === "PROMOTED" ? "PROMOTED · SINGLE RUN" : "NOT PROMOTED · SINGLE RUN"}
        </span>
      </div>

      <div className="mt-6 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-5 py-4">
        <p className="font-mono text-sm text-[#f3f5f8]" data-multigen-equation>
          {MULTIGEN_ADVANTAGE_EQUATION}
        </p>
        <p className="mt-1 font-mono text-[11px] text-[#7b8798]">{MULTIGEN_FULL_COST_EQUATION}</p>
        <p className="mt-1 font-mono text-[11px] text-[#7b8798]">{MULTIGEN_CONSTRUCTION_EQUATION}</p>
      </div>

      <dl className="mt-6 grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-5" data-multigen-metric="gen3-construction-decay">
          <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">Gen-3 construction cost decay</dt>
          <dd className="mt-2 text-3xl font-semibold tracking-tight text-[#f3f5f8]">
            {formatSignedPercent(-p.gen3ConstructionDecay.coldToGen2Guided)}
          </dd>
          <dd className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">
            C_construct {formatInt(p.gen3Cold.cConstruct)} cold start → {formatInt(p.gen3Gen2Guided.cConstruct)} Gen-2
            guided, on the same {p.gen3Cold.familyCount} compositional unseen families.
          </dd>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-5" data-multigen-metric="gen3-break-even">
          <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">Break-even N* compression</dt>
          <dd className="mt-2 text-3xl font-semibold tracking-tight text-[#f3f5f8]">
            {formatNStar(p.gen3BreakEvenCompression.coldNStar)} → {formatNStar(p.gen3BreakEvenCompression.gen2GuidedNStar)}
          </dd>
          <dd className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">
            Reuse runs needed before full-cost Value beats the baseline, cold start versus Gen-2 guided.
          </dd>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-5" data-multigen-metric="gen3-single-run">
          <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">Single run, full cost (N = 1)</dt>
          <dd className="mt-2 text-3xl font-semibold tracking-tight text-amber-300">
            {formatSignedPercent(p.gen3Gen2Guided.singleRunFullCostSuccessorAdvantage)}
          </dd>
          <dd className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">
            Execution-only advantage is {formatSignedPercent(p.gen3Gen2Guided.executionOnlySuccessorAdvantage)}, but one
            run cannot repay construction. The single-run non-win stays {p.gen3Gen2Guided.singleRunVerdict}.
          </dd>
        </div>
      </dl>

      <ol className="mt-6 grid gap-3 md:grid-cols-3">
        {trajectory.map((t, i) => (
          <li key={t.label} className="rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-4" data-multigen-generation={t.s.generation}>
            <span className="font-mono text-[11px] text-[#2dd4bf]">0{i + 1}</span>
            <h3 className="mt-1.5 text-sm font-medium text-[#f3f5f8]">{t.label}</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#b6c0ce]">{t.detail}</p>
            <p className="mt-2 font-mono text-[11px] text-[#b6c0ce]">
              {t.s.familyCount} families · C_construct {formatInt(t.s.cConstruct)} · N* {formatNStar(t.s.breakEvenRunsNStar)} ·
              N=1 {t.s.singleRunVerdict}
            </p>
          </li>
        ))}
      </ol>

      <div className="mt-6 overflow-x-auto rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3">
        <p className="font-mono text-xs text-[#b6c0ce]">Gen-3 compositional unseen families · three arms, same inputs</p>
        <table className="mt-3 w-full text-left text-xs" data-multigen-arms-table>
          <thead className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7b8798]">
            <tr>
              <th className="py-2 pr-4">Arm</th>
              <th className="py-2 pr-4">C_construct</th>
              <th className="py-2 pr-4">Motif hits</th>
              <th className="py-2 pr-4">Execution only</th>
              <th className="py-2 pr-4">N = 1 full cost</th>
              <th className="py-2 pr-4">N = 1 verdict</th>
              <th className="py-2 pr-4">N*</th>
              <th className="py-2">N = 10 full cost</th>
            </tr>
          </thead>
          <tbody className="font-mono text-[#b6c0ce]">
            {arms.map((s) => {
              const n10 = s.horizons.find((h) => h.runs === 10);
              return (
                <tr key={s.arm} className="border-t border-white/[0.06]" data-multigen-arm={s.arm}>
                  <td className="py-2 pr-4 text-[#f3f5f8]">{ARM_LABEL[s.arm]}</td>
                  <td className="py-2 pr-4">{formatInt(s.cConstruct)}</td>
                  <td className="py-2 pr-4">
                    {s.motifHits}/{s.familyCount}
                  </td>
                  <td className="py-2 pr-4">{formatSignedPercent(s.executionOnlySuccessorAdvantage)}</td>
                  <td className="py-2 pr-4">{formatSignedPercent(s.singleRunFullCostSuccessorAdvantage)}</td>
                  <td className="py-2 pr-4 text-amber-300">{s.singleRunVerdict}</td>
                  <td className="py-2 pr-4">{formatNStar(s.breakEvenRunsNStar)}</td>
                  <td className="py-2">{n10 === undefined ? "n/a" : formatSignedPercent(n10.fullCostSuccessorAdvantage)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div
        className="mt-6 rounded-xl border border-amber-400/20 bg-amber-400/[0.04] px-5 py-4"
        data-multigen-ood-control={p.oodNonWinPreserved ? "PRESERVED_NOT_PROMOTED" : "CHECK_FAILED"}
      >
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-amber-300">Out-of-distribution control · non-win preserved</p>
        <p className="mt-2 text-sm leading-relaxed text-[#b6c0ce]">
          On {p.oodGuided.familyCount} already-optimal families with fresh inputs, no candidate beats the baseline, so the
          baseline is retained. Single-run full-cost advantage is{" "}
          {formatSignedPercent(p.oodGuided.singleRunFullCostSuccessorAdvantage)} and break-even is{" "}
          {formatNStar(p.oodGuided.breakEvenRunsNStar)}. Verdict: <span className="font-mono text-amber-300">{p.oodGuided.singleRunVerdict}</span>.
          This non-win is kept visible rather than dropped.
        </p>
      </div>

      <details className="mt-6 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3">
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          View per-family construction on the Gen-3 arms
        </summary>
        <div className="mt-3 overflow-x-auto border-t border-white/[0.06] pt-3">
          <table className="w-full text-left text-xs">
            <thead className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7b8798]">
              <tr>
                <th className="py-2 pr-4">Family</th>
                <th className="py-2 pr-4">Arm</th>
                <th className="py-2 pr-4">Incumbent → selected</th>
                <th className="py-2 pr-4">Lookup</th>
                <th className="py-2 pr-4">Candidates run</th>
                <th className="py-2 pr-4">C_construct</th>
                <th className="py-2">Oracle exact</th>
              </tr>
            </thead>
            <tbody className="font-mono text-[#b6c0ce]">
              {arms.flatMap((s) =>
                s.families.map((f) => (
                  <tr key={s.arm + f.familyId} className="border-t border-white/[0.06]">
                    <td className="py-2 pr-4 text-[#f3f5f8]">{f.familyId}</td>
                    <td className="py-2 pr-4">{ARM_LABEL[s.arm]}</td>
                    <td className="py-2 pr-4">
                      {f.incumbent} → {f.selected}
                    </td>
                    <td className="py-2 pr-4">{f.lookupOutcome}</td>
                    <td className="py-2 pr-4">{f.evaluatedCandidates.length}</td>
                    <td className="py-2 pr-4">{formatInt(f.cConstruct)}</td>
                    <td className="py-2">{f.baselineOracleExact && f.selectedOracleExact ? "yes" : "no"}</td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>
      </details>

      <details className="mt-3 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3">
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          View unseen-input disjointness and amortized horizons
        </summary>
        <div className="mt-3 space-y-3 border-t border-white/[0.06] pt-3 text-xs leading-relaxed text-[#b6c0ce]">
          <p data-multigen-disjoint={p.disjointness.allInputsDisjoint ? "DISJOINT" : "OVERLAP"}>
            {p.disjointness.distinctInputCount} of {p.disjointness.familyCount} family inputs have distinct SHA-256
            identities: {p.disjointness.allInputsDisjoint ? "every unseen input is disjoint from the seed inputs." : "overlap detected."}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7b8798]">
                <tr>
                  <th className="py-2 pr-4">Gen-3 arm</th>
                  {HORIZON_RUNS.map((n) => (
                    <th key={n} className="py-2 pr-4">
                      N = {n}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="font-mono text-[#b6c0ce]">
                {arms.map((s) => (
                  <tr key={s.arm} className="border-t border-white/[0.06]">
                    <td className="py-2 pr-4 text-[#f3f5f8]">{ARM_LABEL[s.arm]}</td>
                    {s.horizons.map((h) => (
                      <td key={h.runs} className="py-2 pr-4">
                        {formatSignedPercent(h.fullCostSuccessorAdvantage)} · {h.verdict}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="font-mono text-[10px] text-[#7b8798]">proof {shortHash(p.proofSha256)}</p>
        </div>
      </details>

      <footer
        aria-label="Profile A/B/C honesty boundary"
        data-multigen-honesty-footer
        className="mt-6 rounded-xl border border-white/[0.08] bg-[#090b0e] px-4 py-3"
      >
        <p className="font-mono text-[11px] leading-relaxed text-[#7b8798]">{MULTIGEN_HONESTY_FOOTER}</p>
      </footer>
    </section>
  );
}

export default MultiGenConvergenceCard;
