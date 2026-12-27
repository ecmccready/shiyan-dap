/**
 * M568: Hash-chained SHA-256 multi-generation sealed successor ledger (Gen 1 -> Gen 2 -> Gen 3 + OOD non-win control).
 *
 * M563-M577 Multi-Generation Successor Convergence, Pass 2, PR 1 of 5.
 *
 * Self-contained against origin/main. This module does not import M561, M562, or the parallel
 * Pass 1 modules M563-M567. It reuses only the merged M552 CPU_LIVE kernel library (workload
 * shapes, strategy kernels, independent SHA-256 oracle, five-term cost ledger, hash and Merkle
 * helpers) and builds its own deterministic 3-generation runners:
 *
 *   Gen 1 (seed families, cold start):      M_0 -> M_1 explores every candidate; seals verified
 *                                           motif priors plus negative-prior (non-win) records.
 *   Gen 2 (unseen held-out families):       M_1 -> M_2 runs two arms on the same unseen inputs:
 *                                           COLD_START (full exploration) and EXPERIENCE_GUIDED
 *                                           (sealed-prior lookup, charged, then prior-first trials).
 *   Gen 3 (unseen compositional families):  M_2 -> M_3 runs COLD_START, GEN_1_GUIDED (priors sealed
 *                                           after Gen 1) and GEN_2_GUIDED (priors sealed after Gen 2).
 *   OOD non-win control:                    an already-optimal baseline on an unseen input; the
 *                                           baseline is retained and NOT_PROMOTED is preserved.
 *
 * Every generation uses its own seed, so every workload input SHA-256 is disjoint across
 * generations (dataset-leakage check). Cost is the instrumented five-term operation ledger
 * (Compute + Memory + Network + Coordination + Overhead) counted during live CPU execution.
 *
 *   C_construct(arm) = synthesis + candidate exploration + incumbent baseline + oracle checks + lookup
 *   C_total_N        = C_construct / N + C_exec(successor)
 *   Successor Advantage_N = (V_net_N(successor) - V(baseline)) / V(baseline)
 *
 * Promotion at horizon N requires every counted output to be oracle-exact and a strictly positive
 * net Successor Advantage with construction (and lookup) cost charged. Non-wins are preserved.
 *
 * The ledger is a SHA-256 hash chain. Its Merkle root anchors the canonical upstream roots
 * M380 (ea7dab4b) through M523 (ddf4a79d), with an inclusion proof for every leaf.
 *
 * Profile A CPU_LIVE is the sole live substrate. Profile B Virtual Silicon is SIMULATION_ONLY.
 * Profile C physical chip is NOT_ESTABLISHED. canOverrideCpuGate is false.
 */
import {
  addCosts,
  auditHonesty,
  CANDIDATE_STRATEGIES,
  CANONICAL_UPSTREAM_ROOTS,
  conservationResidual,
  deepFreeze,
  executeStrategy as executeStrategyUncached,
  freezeCost,
  independentOracle as independentOracleUncached,
  isRecord,
  ledgerEntryHash,
  M0_STRATEGY,
  merkleLeafHash,
  round12,
  sha256Float64,
  sha256Json,
  sha256Text,
  SHA256_RE,
  SMP_CLASS_IDS,
  SMP_HONESTY_FOOTER,
  SUCCESSOR_HONESTY,
  buildInclusionProof,
  computeMerkleRoot,
  verifyInclusionProof,
  type FiveTermCost,
  type InclusionProof,
  type LedgerEntry,
  type MerkleLeaf,
  type PromotionVerdict,
  type SmpClassId,
  type SmpWorkload,
  type StrategyId,
  type SuccessorHonestyBlock,
} from "../successor-machine-proof/m552-sealed-successor-ledger";

export {
  addCosts,
  auditHonesty,
  CANONICAL_UPSTREAM_ROOTS,
  conservationResidual,
  deepFreeze,
  isRecord,
  ledgerEntryHash,
  merkleLeafHash,
  round12,
  sha256Float64,
  sha256Json,
  sha256Text,
  SHA256_RE,
  SMP_CLASS_IDS,
  SMP_HONESTY_FOOTER,
  SUCCESSOR_HONESTY,
  computeMerkleRoot,
  verifyInclusionProof,
};
export type {
  FiveTermCost,
  InclusionProof,
  LedgerEntry,
  MerkleLeaf,
  PromotionVerdict,
  SmpClassId,
  SmpWorkload,
  StrategyId,
  SuccessorHonestyBlock,
};


/**
 * Deterministic memoization of pure CPU_LIVE kernel executions and oracle checks, keyed by the
 * workload object identity and strategy. Cached results are identical to fresh executions, so every
 * digest and cost is unchanged; only repeated wall-clock work (replay, tamper probes) is avoided.
 */
const componentIdByWorkload = new WeakMap<SmpWorkload, string>();
const executionMemo = new Map<string, ReturnType<typeof executeStrategyUncached>>();
const oracleMemo = new WeakMap<SmpWorkload, ReturnType<typeof independentOracleUncached>>();

export function executeStrategy(workload: SmpWorkload, strategy: StrategyId): ReturnType<typeof executeStrategyUncached> {
  const key = componentIdByWorkload.get(workload);
  if (key === undefined) return executeStrategyUncached(workload, strategy);
  const memoKey = key + "|" + strategy;
  const hit = executionMemo.get(memoKey);
  if (hit !== undefined) return hit;
  const fresh = executeStrategyUncached(workload, strategy);
  executionMemo.set(memoKey, fresh);
  return fresh;
}

export function independentOracle(workload: SmpWorkload): ReturnType<typeof independentOracleUncached> {
  if (!componentIdByWorkload.has(workload)) return independentOracleUncached(workload);
  const hit = oracleMemo.get(workload);
  if (hit !== undefined) return hit;
  const fresh = independentOracleUncached(workload);
  oracleMemo.set(workload, fresh);
  return fresh;
}

export const MG_SEQUENCE = "M563-M577 Multi-Generation Successor Convergence" as const;
export const M568_CONTRACT = "aethel.multigen-successor.m568-multigen-sealed-ledger/1" as const;
export const M568_MILESTONE = "M568" as const;
export const MG_PASS = "PASS_2_MULTIGEN_SEALED_LEDGER_REPLAY_DECAY_ANTI_OVERCLAIM_API" as const;
export const M568_PR_POSITION = "Pass 2, PR 1 of 5" as const;

export const GENERATION_IDS = Object.freeze([
  "GEN_1_SEED",
  "GEN_2_UNSEEN",
  "GEN_3_COMPOSITIONAL",
  "OOD_NON_WIN_CONTROL",
] as const);
export type GenerationId = (typeof GENERATION_IDS)[number];

export const GENERATION_SEEDS: Readonly<Record<GenerationId, number>> = Object.freeze({
  GEN_1_SEED: 0x6d673101,
  GEN_2_UNSEEN: 0x6d673202,
  GEN_3_COMPOSITIONAL: 0x6d673303,
  OOD_NON_WIN_CONTROL: 0x6d673f04,
});

export type ArmId = "COLD_START" | "EXPERIENCE_GUIDED" | "GEN_1_GUIDED" | "GEN_2_GUIDED";
export type PriorSource = "NONE" | "SEALED_AFTER_GEN_1" | "SEALED_AFTER_GEN_2";

export const MULTIGEN_LEDGER_GENESIS_SHA256 = sha256Text("m568-multigen-sealed-successor-ledger-genesis");

function lcgStream(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s >>> 8;
  };
}

export interface WorkloadComponent {
  readonly componentId: string;
  readonly classId: SmpClassId;
  readonly workload: SmpWorkload;
  readonly inputSha256: string;
}

export interface GenerationWorkload {
  readonly generation: GenerationId;
  readonly familyId: string;
  readonly seed: number;
  readonly compositional: boolean;
  readonly components: readonly WorkloadComponent[];
  readonly inputSha256: string;
}

function buildComponent(classId: SmpClassId, seed: number, componentId: string): WorkloadComponent {
  let workload: SmpWorkload;
  let inputSha256: string;
  if (classId === "matrix-mult") {
    const n = 64 as const;
    const next = lcgStream(seed ^ 0x11);
    const a = new Float64Array(n * n);
    const b = new Float64Array(n * n);
    for (let i = 0; i < a.length; i++) a[i] = (next() % 15) - 7;
    for (let i = 0; i < b.length; i++) b[i] = (next() % 13) - 6;
    const joined = new Float64Array(a.length + b.length);
    joined.set(a, 0);
    joined.set(b, a.length);
    workload = { classId, n, a, b };
    inputSha256 = sha256Float64(joined);
  } else if (classId === "memory-hierarchy") {
    const side = 256 as const;
    const next = lcgStream(seed ^ 0x22);
    const data = new Float64Array(side * side);
    for (let i = 0; i < data.length; i++) data[i] = (next() % 17) - 8;
    workload = { classId, side, data };
    inputSha256 = sha256Float64(data);
  } else if (classId === "interconnect-network") {
    const ranks = 8 as const;
    const length = 1024 as const;
    const buffers: Float64Array[] = [];
    for (let r = 0; r < ranks; r++) {
      const next = lcgStream((seed ^ 0x30) + r);
      const buf = new Float64Array(length);
      for (let i = 0; i < length; i++) buf[i] = (next() % 11) - 5;
      buffers.push(buf);
    }
    const joined = new Float64Array(ranks * length);
    buffers.forEach((b, i) => joined.set(b, i * length));
    workload = { classId, ranks, length, buffers };
    inputSha256 = sha256Float64(joined);
  } else {
    const prefix = 32 as const;
    const decodeSteps = 16 as const;
    const dim = 16 as const;
    const nextTok = lcgStream(seed ^ 0x44);
    const tokens = new Float64Array((prefix + decodeSteps) * dim);
    for (let i = 0; i < tokens.length; i++) tokens[i] = (nextTok() % 9) - 4;
    const nextW = lcgStream(seed ^ 0x45);
    const weights = new Float64Array(dim * dim);
    for (let i = 0; i < weights.length; i++) weights[i] = (nextW() % 5) - 2;
    const joined = new Float64Array(tokens.length + weights.length);
    joined.set(tokens, 0);
    joined.set(weights, tokens.length);
    workload = { classId, prefix, decodeSteps, dim, tokens, weights };
    inputSha256 = sha256Float64(joined);
  }
  componentIdByWorkload.set(workload, componentId + "@" + inputSha256);
  return Object.freeze({ componentId, classId, workload, inputSha256 });
}

function familySeed(generation: GenerationId, familyIndex: number): number {
  return (GENERATION_SEEDS[generation] ^ Math.imul(familyIndex + 1, 0x9e3779b1)) >>> 0;
}

function singleFamily(generation: GenerationId, prefix: string, classId: SmpClassId, index: number): GenerationWorkload {
  const seed = familySeed(generation, index);
  const component = buildComponent(classId, seed, prefix + "-" + classId);
  return Object.freeze({
    generation,
    familyId: prefix + "-" + classId,
    seed,
    compositional: false,
    components: Object.freeze([component]),
    inputSha256: component.inputSha256,
  });
}

function composedFamily(index: number, a: SmpClassId, b: SmpClassId): GenerationWorkload {
  const generation: GenerationId = "GEN_3_COMPOSITIONAL";
  const seed = familySeed(generation, index);
  const familyId = "gen3-composed-" + a + "+" + b;
  const components = Object.freeze([
    buildComponent(a, seed ^ 0x5a5a, familyId + "#0"),
    buildComponent(b, seed ^ 0xa5a5, familyId + "#1"),
  ]);
  return Object.freeze({
    generation,
    familyId,
    seed,
    compositional: true,
    components,
    inputSha256: sha256Text("composed:" + components.map((c) => c.inputSha256).join(":")),
  });
}

export interface MultigenWorkloadTaxonomy {
  readonly gen1: readonly GenerationWorkload[];
  readonly gen2: readonly GenerationWorkload[];
  readonly gen3: readonly GenerationWorkload[];
  readonly ood: readonly GenerationWorkload[];
}

export function generateMultigenTaxonomy(): MultigenWorkloadTaxonomy {
  return Object.freeze({
    gen1: Object.freeze(SMP_CLASS_IDS.map((c, i) => singleFamily("GEN_1_SEED", "gen1-seed", c, i))),
    gen2: Object.freeze(SMP_CLASS_IDS.map((c, i) => singleFamily("GEN_2_UNSEEN", "gen2-unseen", c, i))),
    gen3: Object.freeze([
      composedFamily(0, "matrix-mult", "memory-hierarchy"),
      composedFamily(1, "interconnect-network", "llm-inference-runtime"),
      composedFamily(2, "matrix-mult", "llm-inference-runtime"),
      composedFamily(3, "memory-hierarchy", "interconnect-network"),
    ]),
    ood: Object.freeze([singleFamily("OOD_NON_WIN_CONTROL", "ood-already-optimal", "matrix-mult", 0)]),
  });
}

/** OOD control: the incumbent is already the best known strategy for its class. */
export const OOD_BASELINE_STRATEGY: StrategyId = "matrix-tiled-8";

export function baselineStrategiesFor(family: GenerationWorkload): readonly StrategyId[] {
  if (family.generation === "OOD_NON_WIN_CONTROL") return Object.freeze([OOD_BASELINE_STRATEGY]);
  return Object.freeze(family.components.map((c) => M0_STRATEGY[c.classId]));
}

export interface PriorRecord {
  readonly classId: SmpClassId;
  readonly motifStrategy: StrategyId;
  readonly baselineStrategy: StrategyId;
  readonly negativeStrategies: readonly StrategyId[];
  readonly sourceGeneration: GenerationId;
  readonly verifiedOracleExact: boolean;
  readonly recordSha256: string;
}

export interface SealedPriorStore {
  readonly source: PriorSource;
  readonly records: readonly PriorRecord[];
  readonly storeSha256: string;
}

export const EMPTY_PRIOR_STORE: SealedPriorStore = Object.freeze({
  source: "NONE" as const,
  records: Object.freeze([] as PriorRecord[]),
  storeSha256: sha256Json({ source: "NONE", records: [] }),
});

export type TrialStatus =
  | "VERIFIED_APPLIED"
  | "VERIFIED_NOT_SELECTED"
  | "REJECTED_NOT_EXACT"
  | "REJECTED_NOT_CHEAPER"
  | "SKIPPED_NEGATIVE_PRIOR";

export interface TrialRecord {
  readonly componentId: string;
  readonly classId: SmpClassId;
  readonly strategyId: StrategyId;
  readonly descriptor: string;
  readonly outputSha256: string | null;
  readonly oracleSha256: string;
  readonly oracleExact: boolean;
  readonly executionCost: FiveTermCost | null;
  readonly status: TrialStatus;
}

export interface ComponentConstructionRecord {
  readonly componentId: string;
  readonly classId: SmpClassId;
  readonly inputSha256: string;
  readonly baselineStrategy: StrategyId;
  readonly selectedStrategy: StrategyId;
  readonly baselineRetained: boolean;
  readonly priorConsulted: boolean;
  readonly priorMotif: StrategyId | null;
  readonly priorHit: boolean;
  readonly fallbackToFullExploration: boolean;
  readonly lookupRecordsScanned: number;
  readonly baselineOutputSha256: string;
  readonly selectedOutputSha256: string;
  readonly oracleSha256: string;
  readonly baselineOracleExact: boolean;
  readonly selectedOracleExact: boolean;
  readonly baselineExecutionCost: FiveTermCost;
  readonly selectedExecutionCost: FiveTermCost;
  readonly constructionBreakdown: Readonly<{
    synthesis: FiveTermCost;
    exploration: FiveTermCost;
    incumbentBaseline: FiveTermCost;
    oracle: FiveTermCost;
    lookup: FiveTermCost;
  }>;
  readonly constructionCost: FiveTermCost;
  readonly trials: readonly TrialRecord[];
  readonly evaluatedCandidateCount: number;
  readonly skippedByNegativePriorCount: number;
  readonly conservationHolds: boolean;
}

interface TrialOutcome {
  readonly strategyId: StrategyId;
  readonly outputSha256: string;
  readonly oracleExact: boolean;
  readonly cost: FiveTermCost;
}

function zeroCost(): FiveTermCost {
  return freezeCost({ compute: 0, memory: 0, network: 0, coordination: 0, overhead: 0 });
}

function synthesisCostOf(descriptor: string): FiveTermCost {
  return freezeCost({ compute: 0, memory: 0, network: 0, coordination: 0, overhead: descriptor.length + 1 });
}

function constructComponent(
  component: WorkloadComponent,
  baselineStrategy: StrategyId,
  store: SealedPriorStore,
): ComponentConstructionRecord {
  const classId = component.classId;
  const w = component.workload;
  const baseline = executeStrategy(w, baselineStrategy);
  const oracle = independentOracle(w);
  const baselineSha = sha256Float64(baseline.output);
  const baselineExact = baselineSha === oracle.outputSha256;
  const incumbentBaseline = addCosts(baseline.cost, oracle.cost);

  let synthesis = zeroCost();
  let exploration = zeroCost();
  let oracleCost = oracle.cost;
  const trials: TrialRecord[] = [];
  const outcomes = new Map<StrategyId, TrialOutcome>();

  const runTrial = (strategyId: StrategyId): TrialOutcome => {
    const descriptor = "delta-A:" + component.componentId + ":" + baselineStrategy + "->" + strategyId;
    const syn = synthesisCostOf(descriptor);
    const executed = executeStrategy(w, strategyId);
    const trialOracle = independentOracle(w);
    const outputSha256 = sha256Float64(executed.output);
    synthesis = addCosts(synthesis, syn);
    exploration = addCosts(exploration, executed.cost);
    oracleCost = addCosts(oracleCost, trialOracle.cost);
    const outcome: TrialOutcome = {
      strategyId,
      outputSha256,
      oracleExact: outputSha256 === trialOracle.outputSha256,
      cost: executed.cost,
    };
    outcomes.set(strategyId, outcome);
    return outcome;
  };

  const candidates = CANDIDATE_STRATEGIES[classId].filter((s) => s !== baselineStrategy);
  let lookup = zeroCost();
  let lookupRecordsScanned = 0;
  let priorConsulted = false;
  let priorMotif: StrategyId | null = null;
  let priorHit = false;
  let fallback = false;
  const negative = new Set<StrategyId>();

  if (store.source !== "NONE") {
    priorConsulted = true;
    // Sealed-prior lookup: every stored record is scanned and charged (1 overhead unit per record read).
    lookupRecordsScanned = store.records.length;
    lookup = freezeCost({ compute: 0, memory: store.records.length, network: 0, coordination: 1, overhead: store.records.length });
    const prior = store.records.find((r) => r.classId === classId);
    if (prior !== undefined && prior.verifiedOracleExact) {
      priorMotif = prior.motifStrategy;
      for (const n of prior.negativeStrategies) negative.add(n);
    }
  }

  const order: StrategyId[] = [];
  if (priorMotif !== null && priorMotif !== baselineStrategy && candidates.includes(priorMotif)) {
    order.push(priorMotif);
    const motif = runTrial(priorMotif);
    priorHit = motif.oracleExact && motif.cost.total < baseline.cost.total;
    if (!priorHit) fallback = true;
  } else if (priorConsulted) {
    fallback = true;
  }
  const fullExploration = !priorConsulted || fallback;
  if (fullExploration) {
    for (const s of candidates) {
      if (order.includes(s)) continue;
      if (priorConsulted && negative.has(s)) {
        trials.push(
          Object.freeze({
            componentId: component.componentId,
            classId,
            strategyId: s,
            descriptor: "delta-A:" + component.componentId + ":" + baselineStrategy + "->" + s,
            outputSha256: null,
            oracleSha256: oracle.outputSha256,
            oracleExact: false,
            executionCost: null,
            status: "SKIPPED_NEGATIVE_PRIOR" as const,
          }),
        );
        continue;
      }
      order.push(s);
      runTrial(s);
    }
  }

  let selected: StrategyId = baselineStrategy;
  let selectedCost = baseline.cost.total;
  for (const s of order) {
    const o = outcomes.get(s);
    if (o !== undefined && o.oracleExact && o.cost.total < selectedCost) {
      selected = s;
      selectedCost = o.cost.total;
    }
  }

  for (const s of order) {
    const o = outcomes.get(s);
    if (o === undefined) continue;
    let status: TrialStatus;
    if (!o.oracleExact) status = "REJECTED_NOT_EXACT";
    else if (!(o.cost.total < baseline.cost.total)) status = "REJECTED_NOT_CHEAPER";
    else if (s === selected) status = "VERIFIED_APPLIED";
    else status = "VERIFIED_NOT_SELECTED";
    trials.push(
      Object.freeze({
        componentId: component.componentId,
        classId,
        strategyId: s,
        descriptor: "delta-A:" + component.componentId + ":" + baselineStrategy + "->" + s,
        outputSha256: o.outputSha256,
        oracleSha256: oracle.outputSha256,
        oracleExact: o.oracleExact,
        executionCost: o.cost,
        status,
      }),
    );
  }

  const selectedRun = selected === baselineStrategy ? baseline : executeStrategy(w, selected);
  const selectedOracle = independentOracle(w);
  const selectedSha = sha256Float64(selectedRun.output);
  const selectedExact = selectedSha === selectedOracle.outputSha256;
  oracleCost = addCosts(oracleCost, selectedOracle.cost);

  const constructionCost = addCosts(addCosts(synthesis, exploration), addCosts(addCosts(incumbentBaseline, oracleCost), lookup));
  const conservationHolds = [baseline.cost, selectedRun.cost, constructionCost, lookup, synthesis, exploration, oracleCost].every(
    (c) => conservationResidual(c) === 0,
  );

  return Object.freeze({
    componentId: component.componentId,
    classId,
    inputSha256: component.inputSha256,
    baselineStrategy,
    selectedStrategy: selected,
    baselineRetained: selected === baselineStrategy,
    priorConsulted,
    priorMotif,
    priorHit,
    fallbackToFullExploration: priorConsulted && fallback,
    lookupRecordsScanned,
    baselineOutputSha256: baselineSha,
    selectedOutputSha256: selectedSha,
    oracleSha256: oracle.outputSha256,
    baselineOracleExact: baselineExact,
    selectedOracleExact: selectedExact,
    baselineExecutionCost: baseline.cost,
    selectedExecutionCost: selectedRun.cost,
    constructionBreakdown: Object.freeze({ synthesis, exploration, incumbentBaseline, oracle: oracleCost, lookup }),
    constructionCost,
    trials: Object.freeze(trials),
    evaluatedCandidateCount: order.length,
    skippedByNegativePriorCount: trials.filter((t) => t.status === "SKIPPED_NEGATIVE_PRIOR").length,
    conservationHolds,
  });
}

export function valueOf(useful: number, cost: number): number {
  if (cost <= 0) return 0;
  return round12(useful / cost);
}

export function advantageOf(v1: number, v0: number): number {
  if (v0 === 0) return 0;
  return round12((v1 - v0) / v0);
}

export function advantageAtHorizon(
  useful1: number,
  useful0: number,
  exec0: number,
  exec1: number,
  construct: number,
  n: number,
): number {
  const v0 = exec0 <= 0 ? 0 : useful0 / exec0;
  const net = construct / n + exec1;
  const v1 = net <= 0 ? 0 : useful1 / net;
  return v0 === 0 ? 0 : round12((v1 - v0) / v0);
}

export function breakEvenRunCount(
  useful1: number,
  useful0: number,
  exec0: number,
  exec1: number,
  construct: number,
  exact: boolean,
): number | null {
  if (!exact || useful0 <= 0 || useful1 <= 0) return null;
  for (let n = 1; n <= 1000000; n++) {
    if (advantageAtHorizon(useful1, useful0, exec0, exec1, construct, n) > 0) return n;
  }
  return null;
}

export interface FamilyConstructionRecord {
  readonly generation: GenerationId;
  readonly familyId: string;
  readonly arm: ArmId;
  readonly priorSource: PriorSource;
  readonly inputSha256: string;
  readonly compositional: boolean;
  readonly components: readonly ComponentConstructionRecord[];
  readonly baselineExecutionCostTotal: number;
  readonly selectedExecutionCostTotal: number;
  readonly constructionCost: FiveTermCost;
  readonly lookupCostTotal: number;
  readonly verifiedUsefulBaseline: number;
  readonly verifiedUsefulSuccessor: number;
  readonly allOutputsOracleExact: boolean;
  readonly valueBaseline: number;
  readonly valueSuccessorExecutionOnly: number;
  readonly valueNetSuccessorSingleRun: number;
  readonly successorAdvantageExecutionOnly: number;
  readonly successorAdvantageSingleRun: number;
  readonly breakEvenRunCount: number | null;
  readonly singleRunVerdict: PromotionVerdict;
  readonly baselineRetained: boolean;
  readonly recordSha256: string;
}

export function constructFamily(family: GenerationWorkload, arm: ArmId, store: SealedPriorStore): FamilyConstructionRecord {
  const baselines = baselineStrategiesFor(family);
  const components = family.components.map((c, i) => constructComponent(c, baselines[i], store));
  let construction = zeroCost();
  let lookupTotal = 0;
  let exec0 = 0;
  let exec1 = 0;
  let useful0 = 0;
  let useful1 = 0;
  for (const c of components) {
    construction = addCosts(construction, c.constructionCost);
    lookupTotal += c.constructionBreakdown.lookup.total;
    exec0 += c.baselineExecutionCost.total;
    exec1 += c.selectedExecutionCost.total;
    useful0 += c.baselineOracleExact ? 1 : 0;
    useful1 += c.selectedOracleExact ? 1 : 0;
  }
  const exact = components.every((c) => c.baselineOracleExact && c.selectedOracleExact);
  const valueBaseline = valueOf(useful0, exec0);
  const valueExecOnly = valueOf(useful1, exec1);
  const valueNet = valueOf(useful1, construction.total + exec1);
  const advNet = advantageOf(valueNet, valueBaseline);
  const body = {
    generation: family.generation,
    familyId: family.familyId,
    arm,
    priorSource: store.source,
    inputSha256: family.inputSha256,
    compositional: family.compositional,
    components: Object.freeze(components),
    baselineExecutionCostTotal: exec0,
    selectedExecutionCostTotal: exec1,
    constructionCost: construction,
    lookupCostTotal: lookupTotal,
    verifiedUsefulBaseline: useful0,
    verifiedUsefulSuccessor: useful1,
    allOutputsOracleExact: exact,
    valueBaseline,
    valueSuccessorExecutionOnly: valueExecOnly,
    valueNetSuccessorSingleRun: valueNet,
    successorAdvantageExecutionOnly: advantageOf(valueExecOnly, valueBaseline),
    successorAdvantageSingleRun: advNet,
    breakEvenRunCount: breakEvenRunCount(useful1, useful0, exec0, exec1, construction.total, exact),
    singleRunVerdict: (exact && advNet > 0 ? "PROMOTED" : "NOT_PROMOTED") as PromotionVerdict,
    baselineRetained: components.every((c) => c.baselineRetained),
  };
  return Object.freeze({ ...body, recordSha256: sha256Json(body) });
}

export interface ArmAggregate {
  readonly generation: GenerationId;
  readonly arm: ArmId;
  readonly priorSource: PriorSource;
  readonly familyCount: number;
  readonly baselineExecutionCostTotal: number;
  readonly selectedExecutionCostTotal: number;
  readonly constructionCost: FiveTermCost;
  readonly lookupCostTotal: number;
  readonly evaluatedCandidateCount: number;
  readonly verifiedUsefulBaseline: number;
  readonly verifiedUsefulSuccessor: number;
  readonly allOutputsOracleExact: boolean;
  readonly valueBaseline: number;
  readonly valueNetSuccessorSingleRun: number;
  readonly successorAdvantageExecutionOnly: number;
  readonly successorAdvantageSingleRun: number;
  readonly breakEvenRunCount: number | null;
  readonly singleRunVerdict: PromotionVerdict;
  readonly families: readonly FamilyConstructionRecord[];
}

export function aggregateArm(generation: GenerationId, arm: ArmId, store: SealedPriorStore, families: readonly FamilyConstructionRecord[]): ArmAggregate {
  let construction = zeroCost();
  let lookupTotal = 0;
  let exec0 = 0;
  let exec1 = 0;
  let useful0 = 0;
  let useful1 = 0;
  let evaluated = 0;
  for (const f of families) {
    construction = addCosts(construction, f.constructionCost);
    lookupTotal += f.lookupCostTotal;
    exec0 += f.baselineExecutionCostTotal;
    exec1 += f.selectedExecutionCostTotal;
    useful0 += f.verifiedUsefulBaseline;
    useful1 += f.verifiedUsefulSuccessor;
    for (const c of f.components) evaluated += c.evaluatedCandidateCount;
  }
  const exact = families.every((f) => f.allOutputsOracleExact);
  const valueBaseline = valueOf(useful0, exec0);
  const advNet = advantageOf(valueOf(useful1, construction.total + exec1), valueBaseline);
  return Object.freeze({
    generation,
    arm,
    priorSource: store.source,
    familyCount: families.length,
    baselineExecutionCostTotal: exec0,
    selectedExecutionCostTotal: exec1,
    constructionCost: construction,
    lookupCostTotal: lookupTotal,
    evaluatedCandidateCount: evaluated,
    verifiedUsefulBaseline: useful0,
    verifiedUsefulSuccessor: useful1,
    allOutputsOracleExact: exact,
    valueBaseline,
    valueNetSuccessorSingleRun: valueOf(useful1, construction.total + exec1),
    successorAdvantageExecutionOnly: advantageOf(valueOf(useful1, exec1), valueBaseline),
    successorAdvantageSingleRun: advNet,
    breakEvenRunCount: breakEvenRunCount(useful1, useful0, exec0, exec1, construction.total, exact),
    singleRunVerdict: (exact && advNet > 0 ? "PROMOTED" : "NOT_PROMOTED") as PromotionVerdict,
    families: Object.freeze([...families]),
  });
}

function runArm(generation: GenerationId, arm: ArmId, store: SealedPriorStore, families: readonly GenerationWorkload[]): ArmAggregate {
  return aggregateArm(generation, arm, store, families.map((f) => constructFamily(f, arm, store)));
}

/** Seal verified motif priors and negative-prior (non-win) records from completed generation arms. */
export function sealPriorStore(source: PriorSource, arms: readonly ArmAggregate[], previous: SealedPriorStore): SealedPriorStore {
  const byClass = new Map<SmpClassId, { motif: StrategyId; baseline: StrategyId; negatives: Set<StrategyId>; gen: GenerationId; exact: boolean }>();
  for (const r of previous.records) {
    byClass.set(r.classId, {
      motif: r.motifStrategy,
      baseline: r.baselineStrategy,
      negatives: new Set(r.negativeStrategies),
      gen: r.sourceGeneration,
      exact: r.verifiedOracleExact,
    });
  }
  for (const arm of arms) {
    for (const f of arm.families) {
      for (const c of f.components) {
        const existing = byClass.get(c.classId);
        const negatives = existing?.negatives ?? new Set<StrategyId>();
        for (const t of c.trials) {
          if (t.status === "REJECTED_NOT_CHEAPER" || t.status === "REJECTED_NOT_EXACT") negatives.add(t.strategyId);
        }
        if (existing === undefined) {
          byClass.set(c.classId, {
            motif: c.selectedStrategy,
            baseline: c.baselineStrategy,
            negatives,
            gen: f.generation,
            exact: c.selectedOracleExact,
          });
        } else {
          existing.negatives = negatives;
          if (existing.motif === existing.baseline && c.selectedStrategy !== c.baselineStrategy) {
            existing.motif = c.selectedStrategy;
            existing.exact = c.selectedOracleExact;
          }
        }
      }
    }
  }
  const records: PriorRecord[] = SMP_CLASS_IDS.filter((c) => byClass.has(c)).map((classId) => {
    const e = byClass.get(classId);
    if (e === undefined) throw new Error("M568: missing prior for " + classId);
    const body = {
      classId,
      motifStrategy: e.motif,
      baselineStrategy: e.baseline,
      negativeStrategies: Object.freeze([...e.negatives].sort()),
      sourceGeneration: e.gen,
      verifiedOracleExact: e.exact,
    };
    return Object.freeze({ ...body, recordSha256: sha256Json(body) });
  });
  const frozenRecords = Object.freeze(records);
  return Object.freeze({ source, records: frozenRecords, storeSha256: sha256Json({ source, records: frozenRecords }) });
}

export interface MultigenRun {
  readonly taxonomy: MultigenWorkloadTaxonomy;
  readonly gen1Cold: ArmAggregate;
  readonly priorsAfterGen1: SealedPriorStore;
  readonly gen2Cold: ArmAggregate;
  readonly gen2Guided: ArmAggregate;
  readonly priorsAfterGen2: SealedPriorStore;
  readonly gen3Cold: ArmAggregate;
  readonly gen3Gen1Guided: ArmAggregate;
  readonly gen3Gen2Guided: ArmAggregate;
  readonly oodCold: ArmAggregate;
  readonly oodGuided: ArmAggregate;
}

let cachedRun: MultigenRun | null = null;

export function runMultigenSuccessor(): MultigenRun {
  if (cachedRun !== null) return cachedRun;
  const taxonomy = generateMultigenTaxonomy();
  const gen1Cold = runArm("GEN_1_SEED", "COLD_START", EMPTY_PRIOR_STORE, taxonomy.gen1);
  const priorsAfterGen1 = sealPriorStore("SEALED_AFTER_GEN_1", [gen1Cold], EMPTY_PRIOR_STORE);
  const gen2Cold = runArm("GEN_2_UNSEEN", "COLD_START", EMPTY_PRIOR_STORE, taxonomy.gen2);
  const gen2Guided = runArm("GEN_2_UNSEEN", "EXPERIENCE_GUIDED", priorsAfterGen1, taxonomy.gen2);
  const priorsAfterGen2 = sealPriorStore("SEALED_AFTER_GEN_2", [gen2Cold, gen2Guided], priorsAfterGen1);
  const gen3Cold = runArm("GEN_3_COMPOSITIONAL", "COLD_START", EMPTY_PRIOR_STORE, taxonomy.gen3);
  const gen3Gen1Guided = runArm("GEN_3_COMPOSITIONAL", "GEN_1_GUIDED", priorsAfterGen1, taxonomy.gen3);
  const gen3Gen2Guided = runArm("GEN_3_COMPOSITIONAL", "GEN_2_GUIDED", priorsAfterGen2, taxonomy.gen3);
  const oodCold = runArm("OOD_NON_WIN_CONTROL", "COLD_START", EMPTY_PRIOR_STORE, taxonomy.ood);
  const oodGuided = runArm("OOD_NON_WIN_CONTROL", "GEN_2_GUIDED", priorsAfterGen2, taxonomy.ood);
  cachedRun = Object.freeze({
    taxonomy,
    gen1Cold,
    priorsAfterGen1,
    gen2Cold,
    gen2Guided,
    priorsAfterGen2,
    gen3Cold,
    gen3Gen1Guided,
    gen3Gen2Guided,
    oodCold,
    oodGuided,
  });
  return cachedRun;
}

export interface SealedMultigenLedger {
  readonly genesisSha256: string;
  readonly entries: readonly LedgerEntry[];
  readonly headSha256: string;
  readonly payloads: readonly Readonly<{ kind: string; payload: unknown; payloadSha256: string }>[];
}

export function chainMultigenLedger(payloads: readonly Readonly<{ kind: string; payload: unknown }>[]): SealedMultigenLedger {
  const entries: LedgerEntry[] = [];
  const stored: { kind: string; payload: unknown; payloadSha256: string }[] = [];
  let prev = MULTIGEN_LEDGER_GENESIS_SHA256;
  payloads.forEach((p, index) => {
    const payloadSha256 = sha256Json(p.payload);
    const entrySha256 = ledgerEntryHash(index, p.kind, payloadSha256, prev);
    entries.push(Object.freeze({ index, kind: p.kind, payloadSha256, prevEntrySha256: prev, entrySha256 }));
    stored.push(Object.freeze({ kind: p.kind, payload: p.payload, payloadSha256 }));
    prev = entrySha256;
  });
  return Object.freeze({
    genesisSha256: MULTIGEN_LEDGER_GENESIS_SHA256,
    entries: Object.freeze(entries),
    headSha256: prev,
    payloads: Object.freeze(stored),
  });
}

export function verifyMultigenHashChain(ledger: SealedMultigenLedger): boolean {
  if (ledger.genesisSha256 !== MULTIGEN_LEDGER_GENESIS_SHA256) return false;
  if (ledger.entries.length !== ledger.payloads.length) return false;
  let prev = MULTIGEN_LEDGER_GENESIS_SHA256;
  for (let i = 0; i < ledger.entries.length; i++) {
    const e = ledger.entries[i];
    const p = ledger.payloads[i];
    if (e.index !== i || e.kind !== p.kind) return false;
    if (e.prevEntrySha256 !== prev) return false;
    if (sha256Json(p.payload) !== p.payloadSha256 || p.payloadSha256 !== e.payloadSha256) return false;
    if (ledgerEntryHash(e.index, e.kind, e.payloadSha256, e.prevEntrySha256) !== e.entrySha256) return false;
    prev = e.entrySha256;
  }
  return ledger.headSha256 === prev;
}

export interface DisjointnessAudit {
  readonly componentInputCount: number;
  readonly uniqueComponentInputCount: number;
  readonly familyInputCount: number;
  readonly uniqueFamilyInputCount: number;
  readonly seedsDistinct: boolean;
  readonly allInputsDisjoint: boolean;
  readonly pairwiseGenerationOverlaps: readonly Readonly<{ a: GenerationId; b: GenerationId; overlapCount: number }>[];
}

export function auditDisjointness(t: MultigenWorkloadTaxonomy): DisjointnessAudit {
  const groups: { id: GenerationId; families: readonly GenerationWorkload[] }[] = [
    { id: "GEN_1_SEED", families: t.gen1 },
    { id: "GEN_2_UNSEEN", families: t.gen2 },
    { id: "GEN_3_COMPOSITIONAL", families: t.gen3 },
    { id: "OOD_NON_WIN_CONTROL", families: t.ood },
  ];
  const componentHashes = groups.flatMap((g) => g.families.flatMap((f) => f.components.map((c) => c.inputSha256)));
  const familyHashes = groups.flatMap((g) => g.families.map((f) => f.inputSha256));
  const overlaps: { a: GenerationId; b: GenerationId; overlapCount: number }[] = [];
  for (let i = 0; i < groups.length; i++) {
    for (let j = i + 1; j < groups.length; j++) {
      const setA = new Set(groups[i].families.flatMap((f) => f.components.map((c) => c.inputSha256)));
      const overlapCount = groups[j].families.flatMap((f) => f.components.map((c) => c.inputSha256)).filter((h) => setA.has(h)).length;
      overlaps.push(Object.freeze({ a: groups[i].id, b: groups[j].id, overlapCount }));
    }
  }
  const seeds = new Set(Object.values(GENERATION_SEEDS));
  return Object.freeze({
    componentInputCount: componentHashes.length,
    uniqueComponentInputCount: new Set(componentHashes).size,
    familyInputCount: familyHashes.length,
    uniqueFamilyInputCount: new Set(familyHashes).size,
    seedsDistinct: seeds.size === GENERATION_IDS.length,
    allInputsDisjoint:
      new Set(componentHashes).size === componentHashes.length &&
      new Set(familyHashes).size === familyHashes.length &&
      overlaps.every((o) => o.overlapCount === 0),
    pairwiseGenerationOverlaps: Object.freeze(overlaps),
  });
}

function describeTaxonomy(families: readonly GenerationWorkload[]): unknown {
  return families.map((f) => ({
    generation: f.generation,
    familyId: f.familyId,
    seed: f.seed,
    compositional: f.compositional,
    inputSha256: f.inputSha256,
    components: f.components.map((c) => ({ componentId: c.componentId, classId: c.classId, inputSha256: c.inputSha256 })),
  }));
}

function armSummary(a: ArmAggregate): unknown {
  return {
    generation: a.generation,
    arm: a.arm,
    priorSource: a.priorSource,
    constructionCostTotal: a.constructionCost.total,
    lookupCostTotal: a.lookupCostTotal,
    evaluatedCandidateCount: a.evaluatedCandidateCount,
    baselineExecutionCostTotal: a.baselineExecutionCostTotal,
    selectedExecutionCostTotal: a.selectedExecutionCostTotal,
    successorAdvantageSingleRun: a.successorAdvantageSingleRun,
    successorAdvantageExecutionOnly: a.successorAdvantageExecutionOnly,
    breakEvenRunCount: a.breakEvenRunCount,
    singleRunVerdict: a.singleRunVerdict,
    allOutputsOracleExact: a.allOutputsOracleExact,
  };
}

export const M568_PROMOTION_RULE =
  "PROMOTED at horizon N only when every baseline and successor output is SHA-256 exact against the independent oracle, the full construction cost including sealed-prior lookup is charged via C_total_N = C_construct / N + C_exec(successor), and the net Successor Advantage is strictly greater than 0. Otherwise NOT_PROMOTED, preserved as measured. Execution-only advantage is reported for transparency and never used for promotion." as const;

export interface M568MultigenSealedLedgerManifest {
  readonly contract: typeof M568_CONTRACT;
  readonly milestone: typeof M568_MILESTONE;
  readonly sequence: typeof MG_SEQUENCE;
  readonly pass: typeof MG_PASS;
  readonly prPosition: typeof M568_PR_POSITION;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly equation: "Successor Advantage = (V(successor) - V(baseline)) / V(baseline)";
  readonly valueEquation: "Value = VerifiedUsefulComputation / (Compute + Memory + Network + Coordination + Overhead)";
  readonly netCostRule: "C_total_N = (C_construct + C_lookup) / N + C_exec(successor); single-run N=1 charges full construction and lookup cost";
  readonly promotionRule: string;
  readonly generationSeeds: typeof GENERATION_SEEDS;
  readonly disjointness: DisjointnessAudit;
  readonly gen1Cold: ArmAggregate;
  readonly priorsAfterGen1: SealedPriorStore;
  readonly gen2Cold: ArmAggregate;
  readonly gen2Guided: ArmAggregate;
  readonly priorsAfterGen2: SealedPriorStore;
  readonly gen3Cold: ArmAggregate;
  readonly gen3Gen1Guided: ArmAggregate;
  readonly gen3Gen2Guided: ArmAggregate;
  readonly oodControl: Readonly<{
    familyId: string;
    baselineStrategy: StrategyId;
    cold: ArmAggregate;
    guided: ArmAggregate;
    baselineRetained: boolean;
    nonWinPreserved: boolean;
  }>;
  readonly ledger: SealedMultigenLedger;
  readonly canonicalUpstreamRoots: readonly Readonly<{
    milestone: string;
    merkleRootSha256: string;
    canonicalPrefix: string;
    prefixMatched: boolean;
  }>[];
  readonly lineage: Readonly<{
    merkleRootSha256: string;
    leafCount: number;
    leaves: readonly MerkleLeaf[];
    inclusionProofs: readonly InclusionProof[];
    verifiedInclusionProofCount: number;
    allInclusionProofsVerified: boolean;
    allCanonicalPrefixesMatched: boolean;
  }>;
  readonly honesty: SuccessorHonestyBlock;
  readonly honestyFooter: typeof SMP_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m568MultigenSealedLedgerManifestSha256: string;
}

let cachedM568: M568MultigenSealedLedgerManifest | null = null;

export function buildM568MultigenSealedLedgerManifestUncached(): M568MultigenSealedLedgerManifest {
  const run = runMultigenSuccessor();
  const t = run.taxonomy;
  const disjointness = auditDisjointness(t);
  const payloads = [
    {
      kind: "GENERATION_TAXONOMY_AND_DISJOINTNESS",
      payload: {
        seeds: GENERATION_SEEDS,
        gen1: describeTaxonomy(t.gen1),
        gen2: describeTaxonomy(t.gen2),
        gen3: describeTaxonomy(t.gen3),
        ood: describeTaxonomy(t.ood),
        disjointness,
      },
    },
    { kind: "GEN_1_SEED_COLD_START_M0_TO_M1", payload: { substrate: "CPU_LIVE", arm: run.gen1Cold } },
    { kind: "SEALED_PRIORS_AFTER_GEN_1", payload: run.priorsAfterGen1 },
    {
      kind: "GEN_2_UNSEEN_M1_TO_M2_COLD_VS_GUIDED",
      payload: { substrate: "CPU_LIVE", coldStart: run.gen2Cold, experienceGuided: run.gen2Guided },
    },
    { kind: "SEALED_PRIORS_AFTER_GEN_2", payload: run.priorsAfterGen2 },
    {
      kind: "GEN_3_COMPOSITIONAL_M2_TO_M3_COLD_VS_GEN1_GUIDED_VS_GEN2_GUIDED",
      payload: {
        substrate: "CPU_LIVE",
        coldStart: run.gen3Cold,
        gen1Guided: run.gen3Gen1Guided,
        gen2Guided: run.gen3Gen2Guided,
      },
    },
    {
      kind: "OOD_NON_WIN_CONTROL",
      payload: { substrate: "CPU_LIVE", baselineStrategy: OOD_BASELINE_STRATEGY, cold: run.oodCold, guided: run.oodGuided },
    },
    {
      kind: "MULTIGEN_VERDICTS",
      payload: {
        promotionRule: M568_PROMOTION_RULE,
        arms: [
          armSummary(run.gen1Cold),
          armSummary(run.gen2Cold),
          armSummary(run.gen2Guided),
          armSummary(run.gen3Cold),
          armSummary(run.gen3Gen1Guided),
          armSummary(run.gen3Gen2Guided),
          armSummary(run.oodCold),
          armSummary(run.oodGuided),
        ],
        oodNonWinPreserved: run.oodCold.singleRunVerdict === "NOT_PROMOTED" && run.oodGuided.singleRunVerdict === "NOT_PROMOTED",
      },
    },
  ];
  const ledger = chainMultigenLedger(payloads);
  const canonicalUpstreamRoots = Object.freeze(
    CANONICAL_UPSTREAM_ROOTS.map((u) =>
      Object.freeze({
        milestone: u.milestone,
        merkleRootSha256: u.merkleRootSha256,
        canonicalPrefix: u.canonicalPrefix,
        prefixMatched: u.merkleRootSha256.startsWith(u.canonicalPrefix),
      }),
    ),
  );
  const rawLeaves: { leafId: string; milestone: string; kind: "LEDGER_ENTRY" | "UPSTREAM_CANONICAL_ROOT"; anchorSha256: string }[] = [
    ...ledger.entries.map((e) => ({
      leafId: "LEDGER_" + String(e.index) + "_" + e.kind,
      milestone: "M568",
      kind: "LEDGER_ENTRY" as const,
      anchorSha256: e.entrySha256,
    })),
    ...canonicalUpstreamRoots.map((u) => ({
      leafId: u.milestone + "_CANONICAL_ROOT",
      milestone: u.milestone,
      kind: "UPSTREAM_CANONICAL_ROOT" as const,
      anchorSha256: u.merkleRootSha256,
    })),
  ];
  const leaves: readonly MerkleLeaf[] = Object.freeze(
    rawLeaves.map((l) => Object.freeze({ ...l, leafHashSha256: merkleLeafHash(l.leafId, l.anchorSha256) })),
  );
  const merkleRootSha256 = computeMerkleRoot(leaves.map((l) => l.leafHashSha256));
  const inclusionProofs = Object.freeze(leaves.map((_, i) => buildInclusionProof(leaves, i, merkleRootSha256)));
  const verifiedInclusionProofCount = inclusionProofs.filter((p) => verifyInclusionProof(p, merkleRootSha256, leaves.length)).length;
  const oodFamily = t.ood[0];
  const body = {
    contract: M568_CONTRACT,
    milestone: M568_MILESTONE,
    sequence: MG_SEQUENCE,
    pass: MG_PASS,
    prPosition: M568_PR_POSITION,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    equation: "Successor Advantage = (V(successor) - V(baseline)) / V(baseline)" as const,
    valueEquation: "Value = VerifiedUsefulComputation / (Compute + Memory + Network + Coordination + Overhead)" as const,
    netCostRule: "C_total_N = (C_construct + C_lookup) / N + C_exec(successor); single-run N=1 charges full construction and lookup cost" as const,
    promotionRule: M568_PROMOTION_RULE,
    generationSeeds: GENERATION_SEEDS,
    disjointness,
    gen1Cold: run.gen1Cold,
    priorsAfterGen1: run.priorsAfterGen1,
    gen2Cold: run.gen2Cold,
    gen2Guided: run.gen2Guided,
    priorsAfterGen2: run.priorsAfterGen2,
    gen3Cold: run.gen3Cold,
    gen3Gen1Guided: run.gen3Gen1Guided,
    gen3Gen2Guided: run.gen3Gen2Guided,
    oodControl: Object.freeze({
      familyId: oodFamily.familyId,
      baselineStrategy: OOD_BASELINE_STRATEGY,
      cold: run.oodCold,
      guided: run.oodGuided,
      baselineRetained: run.oodCold.families.every((f) => f.baselineRetained) && run.oodGuided.families.every((f) => f.baselineRetained),
      nonWinPreserved: run.oodCold.singleRunVerdict === "NOT_PROMOTED" && run.oodGuided.singleRunVerdict === "NOT_PROMOTED",
    }),
    ledger,
    canonicalUpstreamRoots,
    lineage: Object.freeze({
      merkleRootSha256,
      leafCount: leaves.length,
      leaves,
      inclusionProofs,
      verifiedInclusionProofCount,
      allInclusionProofsVerified: verifiedInclusionProofCount === leaves.length,
      allCanonicalPrefixesMatched: canonicalUpstreamRoots.every((r) => r.prefixMatched),
    }),
    honesty: SUCCESSOR_HONESTY,
    honestyFooter: SMP_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  return deepFreeze({ ...body, m568MultigenSealedLedgerManifestSha256: sha256Json(body) });
}

export function buildM568MultigenSealedLedgerManifest(): M568MultigenSealedLedgerManifest {
  if (cachedM568 === null) cachedM568 = buildM568MultigenSealedLedgerManifestUncached();
  return cachedM568;
}

export interface VerificationResult {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export function verifyM568MultigenSealedLedgerManifest(candidate: unknown): VerificationResult {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m568MultigenSealedLedgerManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_RE.test(claimed) || claimed !== sha256Json(rest)) {
    codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  }
  const live = buildM568MultigenSealedLedgerManifest();
  if (claimed !== live.m568MultigenSealedLedgerManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditHonesty(candidate.honesty));
  const ledger = candidate.ledger;
  if (!isRecord(ledger) || !Array.isArray(ledger.entries) || !Array.isArray(ledger.payloads)) {
    codes.push("REJECTED_MALFORMED_LEDGER");
  } else if (!verifyMultigenHashChain(ledger as unknown as SealedMultigenLedger)) {
    codes.push("REJECTED_HASH_CHAIN");
  }
  const lineage = candidate.lineage;
  if (!isRecord(lineage) || !Array.isArray(lineage.inclusionProofs) || !Array.isArray(lineage.leaves)) {
    codes.push("REJECTED_MALFORMED_LINEAGE");
  } else {
    if (lineage.merkleRootSha256 !== live.lineage.merkleRootSha256) codes.push("REJECTED_MERKLE_ROOT_MISMATCH");
    for (const proof of lineage.inclusionProofs) {
      if (!verifyInclusionProof(proof, live.lineage.merkleRootSha256, live.lineage.leafCount)) {
        codes.push("REJECTED_INCLUSION_PROOF");
        break;
      }
    }
    for (const leaf of lineage.leaves) {
      if (!isRecord(leaf) || typeof leaf.leafId !== "string" || typeof leaf.anchorSha256 !== "string") {
        codes.push("REJECTED_MALFORMED_LEAF");
        break;
      }
      if (leaf.leafHashSha256 !== merkleLeafHash(leaf.leafId, leaf.anchorSha256)) {
        codes.push("REJECTED_TAMPERED_MERKLE_LEAF");
        break;
      }
    }
  }
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
