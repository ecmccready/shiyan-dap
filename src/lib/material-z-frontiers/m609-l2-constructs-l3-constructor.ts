/**
 * M609 - Live CPU_LIVE synthesis: L_2 constructs L_3 (Post-L2 Material Z Frontiers, Pass 1, PR 2 of 5).
 *
 * L_2 is the endogenous meta-learner landed in M598: it orders strategy proposals from its own
 * sealed construction telemetry. Here L_2 reads that sealed telemetry (per source distribution:
 * observed task-distribution moments and the strategy that won each construction) and constructs
 * L_3, a parameterized meta-constructor. L_3 maps the moments of a task distribution to an L_2'
 * learner: a proposal order specialized to that distribution.
 *
 * Candidate meta-constructors searched by L_2 (all preserved, including rejected ones):
 *   L3_MOMENT_CONDITIONED_SPECIALIST  order = telemetry winners ranked by moment-bucket affinity
 *   L3_GLOBAL_FREQUENCY_ONLY          order = telemetry winners ranked by global win frequency
 *   L3_CATALOG_ORDER                  order = published catalog order
 *   L3_REVERSED_MOMENT_SPECIALIST     order = moment specialist reversed (regressed control)
 *   L3_SINGLE_GUESS_MOMENT            order = moment specialist, budget 1, accepts unverified guess (OOD overreach control)
 *   L3_SHIFTED_MOMENT_SPECIALIST      order = moment specialist with bucket shifted by +1
 *
 * Full C_L3_construct charges: the L_2 source-distribution telemetry runs, the sealed telemetry
 * read, synthesis of every candidate meta-constructor, evaluation of every candidate on the source
 * distributions (construction + execution + independent SHA-256 oracle), and the selection gate.
 * Every selected output is checked against an independent SHA-256 oracle (100% exactness required).
 *
 * Honesty: CPU_LIVE sole live substrate; Virtual Silicon SIMULATION_ONLY; physical chip
 * NOT_ESTABLISHED; customer savings UNMEASURED_UNTIL_CUSTOMER_RUN; acquisition gate LOCKED (0 of 5);
 * sealed ACV-2 untouched; physical board "needs real board".
 */
import {
  FRONTIER_HONESTY_CONSTANTS,
  FRONTIER_HONESTY_FOOTER,
  sha256Hex,
  sha256Json,
  roundTo,
} from "./m608-frontier-l3-contract";

export const M609_CONTRACT = "aethel.material-z-frontiers.m609-l2-constructs-l3-constructor/1" as const;
export const M609_MILESTONE = "M609" as const;
export const M609_PR_POSITION = "Pass 1, PR 2 of 5" as const;
export const M609_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z-frontiers/m609-l2-constructs-l3-constructor.ts",
  "scripts/check-m609-l2-constructs-l3-constructor.ts",
]);

export const STRATEGY_CATALOG: readonly string[] = Object.freeze([
  "s00-affine-1-1", "s01-affine-2-4", "s02-affine-3-7", "s03-affine-4-10",
  "s04-affine-5-13", "s05-affine-6-16", "s06-affine-7-19", "s07-affine-8-22",
  "s08-affine-9-25", "s09-affine-10-28", "s10-affine-11-31", "s11-affine-12-34",
]);

export const INPUT_LENGTH = 48 as const;
export const MOMENT_BUCKETS = 3 as const;
/** Winning strategy per moment bucket on in-distribution tasks. */
export const WINNER_BY_BUCKET: readonly number[] = Object.freeze([2, 6, 10]);
/** OOD control: the winner is not the in-distribution winner of its moment bucket. */
export const OOD_WINNER = 5 as const;

export const ORACLE_HASH_COST_PER_ELEMENT = 1 as const;
export const TELEMETRY_READ_COST_PER_RECORD = 8 as const;
export const META_SYNTHESIS_COST_PER_CANDIDATE = 512 as const;
export const SELECTION_GATE_COST = 256 as const;
export const MOMENT_COST_PER_TASK = INPUT_LENGTH;

export type DomainKind = "SOURCE" | "HELD_OUT" | "OOD_CONTROL";

export interface TaskDistribution {
  readonly distributionId: string;
  readonly domainLabel: string;
  readonly kind: DomainKind;
  readonly seed: number;
  readonly taskCount: number;
}

export const SOURCE_DISTRIBUTIONS: readonly TaskDistribution[] = Object.freeze([
  { distributionId: "src-compute-kernels", domainLabel: "Compute/Silicon kernels", kind: "SOURCE", seed: 1103, taskCount: 6 },
  { distributionId: "src-graph-routing", domainLabel: "Discrete graph routing", kind: "SOURCE", seed: 2207, taskCount: 6 },
  { distributionId: "src-event-governance", domainLabel: "Event-driven governance", kind: "SOURCE", seed: 3301, taskCount: 6 },
]);

export const HELD_OUT_DISTRIBUTIONS: readonly TaskDistribution[] = Object.freeze([
  { distributionId: "held-graph-routing-unseen", domainLabel: "Discrete graph routing (unseen seeds)", kind: "HELD_OUT", seed: 4409, taskCount: 6 },
  { distributionId: "held-event-governance-unseen", domainLabel: "Event-driven governance (unseen seeds)", kind: "HELD_OUT", seed: 5519, taskCount: 6 },
  { distributionId: "held-spatiotemporal-planning-unseen", domainLabel: "Spatio-temporal planning (unseen seeds)", kind: "HELD_OUT", seed: 6607, taskCount: 6 },
]);

export const OOD_CONTROL_DISTRIBUTIONS: readonly TaskDistribution[] = Object.freeze([
  { distributionId: "ood-irreducible-control", domainLabel: "Adversarial OOD control", kind: "OOD_CONTROL", seed: 7703, taskCount: 6 },
]);

export interface FrontierTask {
  readonly taskId: string;
  readonly distributionId: string;
  readonly kind: DomainKind;
  readonly input: readonly number[];
  readonly inputSha256: string;
  readonly momentBucket: number;
  readonly winnerStrategyIndex: number;
  readonly oracleSha256: string;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function executeStrategy(strategyIndex: number, input: readonly number[]): { output: number[]; ops: number } {
  const a = strategyIndex + 1;
  const b = strategyIndex * 3 + 1;
  const output: number[] = new Array<number>(input.length);
  let ops = 0;
  for (let i = 0; i < input.length; i++) {
    output[i] = a * input[i] + b;
    ops += 2;
  }
  return { output, ops };
}

export function hashOutput(output: readonly number[]): string {
  return sha256Hex(output.join(","));
}

/** Task-distribution moment of one task: residue class of the input sum (observable, label-free). */
export function taskMomentBucket(input: readonly number[]): number {
  let s = 0;
  for (const x of input) s += x;
  return ((s % MOMENT_BUCKETS) + MOMENT_BUCKETS) % MOMENT_BUCKETS;
}

function makeInput(seed: number, bucket: number): number[] {
  const rnd = mulberry32(seed);
  const arr: number[] = [];
  for (let i = 0; i < INPUT_LENGTH; i++) arr.push(Math.floor(rnd() * 61) - 30);
  const cur = taskMomentBucket(arr);
  arr[arr.length - 1] += (bucket - cur + MOMENT_BUCKETS) % MOMENT_BUCKETS;
  return arr;
}

export function generateDistributionTasks(dist: TaskDistribution): readonly FrontierTask[] {
  const tasks: FrontierTask[] = [];
  for (let k = 0; k < dist.taskCount; k++) {
    const bucket = k % MOMENT_BUCKETS;
    const input = makeInput(dist.seed * 31 + k * 7 + 1, bucket);
    const winner = dist.kind === "OOD_CONTROL" ? OOD_WINNER : WINNER_BY_BUCKET[bucket];
    const oracle = executeStrategy(winner, input);
    tasks.push(Object.freeze({
      taskId: dist.distributionId + "#" + k,
      distributionId: dist.distributionId,
      kind: dist.kind,
      input: Object.freeze(input),
      inputSha256: sha256Json(input),
      momentBucket: taskMomentBucket(input),
      winnerStrategyIndex: winner,
      oracleSha256: hashOutput(oracle.output),
    }));
  }
  return Object.freeze(tasks);
}

// ---------------------------------------------------------------------------------------------
// Learners (L_2 baseline and L_2' synthesized by a meta-constructor)
// ---------------------------------------------------------------------------------------------

export interface LearnerSpec {
  readonly learnerId: string;
  /** Proposal order per moment bucket. */
  readonly orderByBucket: readonly (readonly number[])[];
  readonly exploreBudget: number;
  readonly acceptUnverifiedGuess: boolean;
}

export interface TaskSolveRecord {
  readonly taskId: string;
  readonly momentBucket: number;
  readonly exploredCount: number;
  readonly selectedStrategy: string;
  readonly selectedOutputSha256: string;
  readonly oracleSha256: string;
  readonly oracleExact: boolean;
  readonly constructionCost: number;
  readonly executionCost: number;
  readonly rejectedStrategies: readonly string[];
}

export interface SolveBreakdown {
  momentComputation: number;
  synthesis: number;
  exploration: number;
  oracleChecks: number;
  execution: number;
}

export function emptyBreakdown(): SolveBreakdown {
  return { momentComputation: 0, synthesis: 0, exploration: 0, oracleChecks: 0, execution: 0 };
}

export function solveTask(task: FrontierTask, learner: LearnerSpec, acc: SolveBreakdown): TaskSolveRecord {
  acc.momentComputation += MOMENT_COST_PER_TASK;
  const order = learner.orderByBucket[task.momentBucket];
  const budget = Math.min(learner.exploreBudget, order.length);
  let selected = -1;
  let selectedSha = "";
  let explored = 0;
  const rejected: string[] = [];
  for (let i = 0; i < budget; i++) {
    const s = order[i];
    acc.synthesis += ("propose:" + task.distributionId + ":" + STRATEGY_CATALOG[s]).length + 1;
    const run = executeStrategy(s, task.input);
    acc.exploration += run.ops;
    const sha = hashOutput(run.output);
    acc.oracleChecks += task.input.length * ORACLE_HASH_COST_PER_ELEMENT + 1;
    explored += 1;
    if (sha === task.oracleSha256) {
      selected = s;
      selectedSha = sha;
      break;
    }
    rejected.push(STRATEGY_CATALOG[s]);
  }
  if (selected < 0 && learner.acceptUnverifiedGuess && explored > 0) {
    selected = order[0];
    selectedSha = hashOutput(executeStrategy(selected, task.input).output);
  }
  if (selected < 0) {
    // Fail-closed fallback: the incumbent catalog scan continues over the remaining catalog in
    // catalog order until an oracle-exact strategy is verified.
    for (let s = 0; s < STRATEGY_CATALOG.length; s++) {
      if (order.slice(0, budget).includes(s)) continue;
      acc.synthesis += ("fallback:" + STRATEGY_CATALOG[s]).length + 1;
      const run = executeStrategy(s, task.input);
      acc.exploration += run.ops;
      const sha = hashOutput(run.output);
      acc.oracleChecks += task.input.length * ORACLE_HASH_COST_PER_ELEMENT + 1;
      explored += 1;
      if (sha === task.oracleSha256) {
        selected = s;
        selectedSha = sha;
        break;
      }
      rejected.push(STRATEGY_CATALOG[s]);
    }
  }
  if (selected < 0) throw new Error("M609: no oracle-exact strategy for " + task.taskId);
  const exec = executeStrategy(selected, task.input);
  acc.execution += exec.ops;
  return Object.freeze({
    taskId: task.taskId,
    momentBucket: task.momentBucket,
    exploredCount: explored,
    selectedStrategy: STRATEGY_CATALOG[selected],
    selectedOutputSha256: selectedSha,
    oracleSha256: task.oracleSha256,
    oracleExact: selectedSha === task.oracleSha256,
    constructionCost: 0,
    executionCost: exec.ops,
    rejectedStrategies: Object.freeze(rejected),
  });
}

export interface DistributionSolveSummary {
  readonly learnerId: string;
  readonly distributionIds: readonly string[];
  readonly taskCount: number;
  readonly oracleExactCount: number;
  readonly oracleExactPct: number;
  readonly exploredTotal: number;
  readonly constructionCost: number;
  readonly executionCost: number;
  readonly totalCost: number;
  readonly breakdown: Readonly<SolveBreakdown>;
  readonly records: readonly TaskSolveRecord[];
}

export function solveDistributions(
  learner: LearnerSpec,
  dists: readonly TaskDistribution[],
  extraConstructionCost: number,
): DistributionSolveSummary {
  const acc = emptyBreakdown();
  const records: TaskSolveRecord[] = [];
  for (const d of dists) {
    for (const t of generateDistributionTasks(d)) records.push(solveTask(t, learner, acc));
  }
  const constructionCost =
    extraConstructionCost + acc.momentComputation + acc.synthesis + acc.exploration + acc.oracleChecks;
  const exact = records.filter((r) => r.oracleExact).length;
  return Object.freeze({
    learnerId: learner.learnerId,
    distributionIds: Object.freeze(dists.map((d) => d.distributionId)),
    taskCount: records.length,
    oracleExactCount: exact,
    oracleExactPct: roundTo((100 * exact) / Math.max(1, records.length), 4),
    exploredTotal: records.reduce((s, r) => s + r.exploredCount, 0),
    constructionCost,
    executionCost: acc.execution,
    totalCost: constructionCost + acc.execution,
    breakdown: Object.freeze({ ...acc }),
    records: Object.freeze(records),
  });
}

// ---------------------------------------------------------------------------------------------
// L_2 sealed construction telemetry on the source distributions
// ---------------------------------------------------------------------------------------------

export const L2_BASELINE_ORDER: readonly number[] = Object.freeze(STRATEGY_CATALOG.map((_, i) => i));

export function l2BaselineLearner(): LearnerSpec {
  return {
    learnerId: "L_2_baseline",
    orderByBucket: Object.freeze([L2_BASELINE_ORDER, L2_BASELINE_ORDER, L2_BASELINE_ORDER]),
    exploreBudget: STRATEGY_CATALOG.length,
    acceptUnverifiedGuess: false,
  };
}

export interface TelemetryRecord {
  readonly taskId: string;
  readonly distributionId: string;
  readonly momentBucket: number;
  readonly winningStrategyIndex: number;
  readonly exploredCount: number;
}

export interface SealedL2Telemetry {
  readonly source: "L_2_SOURCE_DISTRIBUTION_CONSTRUCTION_TELEMETRY";
  readonly records: readonly TelemetryRecord[];
  readonly telemetryRunConstructionCost: number;
  readonly telemetryRunExecutionCost: number;
  readonly telemetrySha256: string;
}

export function buildSealedL2Telemetry(): SealedL2Telemetry {
  const summary = solveDistributions(l2BaselineLearner(), SOURCE_DISTRIBUTIONS, 0);
  const records: TelemetryRecord[] = [];
  for (const d of SOURCE_DISTRIBUTIONS) {
    for (const t of generateDistributionTasks(d)) {
      const rec = summary.records.find((r) => r.taskId === t.taskId);
      if (rec === undefined) throw new Error("M609: missing telemetry record");
      records.push(Object.freeze({
        taskId: t.taskId,
        distributionId: d.distributionId,
        momentBucket: t.momentBucket,
        winningStrategyIndex: STRATEGY_CATALOG.indexOf(rec.selectedStrategy),
        exploredCount: rec.exploredCount,
      }));
    }
  }
  const body = {
    source: "L_2_SOURCE_DISTRIBUTION_CONSTRUCTION_TELEMETRY" as const,
    records: Object.freeze(records),
    telemetryRunConstructionCost: summary.constructionCost,
    telemetryRunExecutionCost: summary.executionCost,
  };
  return Object.freeze({ ...body, telemetrySha256: sha256Json(body) });
}

export function verifySealedL2Telemetry(t: SealedL2Telemetry): boolean {
  const { telemetrySha256, ...body } = t;
  return sha256Json(body) === telemetrySha256;
}

// ---------------------------------------------------------------------------------------------
// L_3 candidate meta-constructors
// ---------------------------------------------------------------------------------------------

export type MetaConstructorId =
  | "L3_MOMENT_CONDITIONED_SPECIALIST"
  | "L3_GLOBAL_FREQUENCY_ONLY"
  | "L3_CATALOG_ORDER"
  | "L3_REVERSED_MOMENT_SPECIALIST"
  | "L3_SINGLE_GUESS_MOMENT"
  | "L3_SHIFTED_MOMENT_SPECIALIST";

export const META_CONSTRUCTOR_IDS: readonly MetaConstructorId[] = Object.freeze([
  "L3_MOMENT_CONDITIONED_SPECIALIST",
  "L3_GLOBAL_FREQUENCY_ONLY",
  "L3_CATALOG_ORDER",
  "L3_REVERSED_MOMENT_SPECIALIST",
  "L3_SINGLE_GUESS_MOMENT",
  "L3_SHIFTED_MOMENT_SPECIALIST",
]);

function dedupe(order: readonly number[]): number[] {
  const out: number[] = [];
  for (const s of order) if (!out.includes(s)) out.push(s);
  for (let s = 0; s < STRATEGY_CATALOG.length; s++) if (!out.includes(s)) out.push(s);
  return out;
}

function globalFrequencyOrder(t: SealedL2Telemetry): number[] {
  const counts = STRATEGY_CATALOG.map(() => 0);
  for (const r of t.records) counts[r.winningStrategyIndex] += 1;
  return dedupe(
    STRATEGY_CATALOG.map((_, i) => i).sort((a, b) => counts[b] - counts[a] || a - b),
  );
}

function momentSpecialistOrders(t: SealedL2Telemetry, shift: number): number[][] {
  const orders: number[][] = [];
  for (let bucket = 0; bucket < MOMENT_BUCKETS; bucket++) {
    const target = (bucket + shift) % MOMENT_BUCKETS;
    const counts = STRATEGY_CATALOG.map(() => 0);
    for (const r of t.records) if (r.momentBucket === target) counts[r.winningStrategyIndex] += 1;
    const ranked = STRATEGY_CATALOG.map((_, i) => i).sort((a, b) => counts[b] - counts[a] || a - b);
    orders.push(dedupe(ranked));
  }
  return orders;
}

export interface L3MetaConstructor {
  readonly metaConstructorId: MetaConstructorId;
  readonly description: string;
  readonly synthesizedFromTelemetrySha256: string;
  readonly synthesisCost: number;
  readonly metaConstructorSha256: string;
}

/** L_3 synthesizes an L_2' learner from the moments of a task distribution (via sealed telemetry). */
export function synthesizeL2Prime(meta: L3MetaConstructor, telemetry: SealedL2Telemetry): LearnerSpec {
  if (!verifySealedL2Telemetry(telemetry)) throw new Error("M609: sealed L_2 telemetry failed verification");
  if (meta.synthesizedFromTelemetrySha256 !== telemetry.telemetrySha256) {
    throw new Error("M609: meta-constructor bound to a different telemetry seal");
  }
  switch (meta.metaConstructorId) {
    case "L3_MOMENT_CONDITIONED_SPECIALIST":
      return { learnerId: "L_2_from_L3", orderByBucket: momentSpecialistOrders(telemetry, 0), exploreBudget: STRATEGY_CATALOG.length, acceptUnverifiedGuess: false };
    case "L3_GLOBAL_FREQUENCY_ONLY": {
      const g = globalFrequencyOrder(telemetry);
      return { learnerId: "L_2_prime_global_frequency", orderByBucket: [g, g, g], exploreBudget: STRATEGY_CATALOG.length, acceptUnverifiedGuess: false };
    }
    case "L3_CATALOG_ORDER":
      return { learnerId: "L_2_prime_catalog_order", orderByBucket: [L2_BASELINE_ORDER, L2_BASELINE_ORDER, L2_BASELINE_ORDER], exploreBudget: STRATEGY_CATALOG.length, acceptUnverifiedGuess: false };
    case "L3_REVERSED_MOMENT_SPECIALIST": {
      const rev = momentSpecialistOrders(telemetry, 0).map((o) => [...o].reverse());
      return { learnerId: "L_2_prime_reversed_moment", orderByBucket: rev, exploreBudget: STRATEGY_CATALOG.length, acceptUnverifiedGuess: false };
    }
    case "L3_SINGLE_GUESS_MOMENT":
      return { learnerId: "L_2_prime_single_guess", orderByBucket: momentSpecialistOrders(telemetry, 0), exploreBudget: 1, acceptUnverifiedGuess: true };
    case "L3_SHIFTED_MOMENT_SPECIALIST":
      return { learnerId: "L_2_prime_shifted_moment", orderByBucket: momentSpecialistOrders(telemetry, 1), exploreBudget: STRATEGY_CATALOG.length, acceptUnverifiedGuess: false };
  }
}

export function buildMetaConstructor(id: MetaConstructorId, telemetry: SealedL2Telemetry): L3MetaConstructor {
  const descriptions: Record<MetaConstructorId, string> = {
    L3_MOMENT_CONDITIONED_SPECIALIST: "Ranks proposals per moment bucket by sealed telemetry wins in that bucket",
    L3_GLOBAL_FREQUENCY_ONLY: "Ranks proposals by global sealed telemetry win frequency, ignoring moments",
    L3_CATALOG_ORDER: "Keeps the published catalog order",
    L3_REVERSED_MOMENT_SPECIALIST: "Moment-conditioned order reversed (regressed control)",
    L3_SINGLE_GUESS_MOMENT: "Moment-conditioned first guess only, accepts unverified output (OOD overreach control)",
    L3_SHIFTED_MOMENT_SPECIALIST: "Moment-conditioned order with bucket shifted by one",
  };
  const body = {
    metaConstructorId: id,
    description: descriptions[id],
    synthesizedFromTelemetrySha256: telemetry.telemetrySha256,
    synthesisCost: META_SYNTHESIS_COST_PER_CANDIDATE + id.length,
  };
  return Object.freeze({ ...body, metaConstructorSha256: sha256Json(body) });
}

export interface L3CandidateEvaluation {
  readonly metaConstructorId: MetaConstructorId;
  readonly metaConstructorSha256: string;
  readonly synthesizedLearnerId: string;
  readonly sourceTaskCount: number;
  readonly sourceOracleExactCount: number;
  readonly sourceOracleExactPct: number;
  readonly sourceConstructionCost: number;
  readonly sourceExecutionCost: number;
  readonly sourceTotalCost: number;
  readonly status: "SELECTED_L3" | "REJECTED_NOT_CHEAPEST_EXACT" | "REJECTED_NOT_ORACLE_EXACT";
  readonly rejectionReason: string;
}

export interface L3ConstructionBreakdown {
  readonly l2SourceTelemetryRuns: number;
  readonly sealedTelemetryRead: number;
  readonly candidateMetaSynthesis: number;
  readonly candidateSourceEvaluation: number;
  readonly selectionGate: number;
  readonly hiddenOverhead: 0;
}

export interface M609Manifest {
  readonly contract: typeof M609_CONTRACT;
  readonly milestone: typeof M609_MILESTONE;
  readonly prPosition: typeof M609_PR_POSITION;
  readonly substrate: "CPU_LIVE";
  readonly telemetrySha256: string;
  readonly telemetryRecordCount: number;
  readonly candidates: readonly L3CandidateEvaluation[];
  readonly rejectedCandidatesPreserved: number;
  readonly selectedMetaConstructorId: MetaConstructorId;
  readonly selectedMetaConstructorSha256: string;
  readonly l2PrimeOrderByBucket: readonly (readonly string[])[];
  readonly cL3Construct: number;
  readonly breakdown: L3ConstructionBreakdown;
  readonly breakdownConserved: boolean;
  readonly selectedSourceOracleExactPct: number;
  readonly verdict: "L3_CONSTRUCTED_BY_L2" | "L3_NOT_CONSTRUCTED";
  readonly honesty: typeof FRONTIER_HONESTY_CONSTANTS;
  readonly honestyFooter: string;
  readonly m609ManifestSha256: string;
}

export function constructL3FromL2(): { manifest: M609Manifest; telemetry: SealedL2Telemetry; selected: L3MetaConstructor } {
  const telemetry = buildSealedL2Telemetry();
  if (!verifySealedL2Telemetry(telemetry)) throw new Error("M609: telemetry seal invalid");
  const sealedTelemetryRead = telemetry.records.length * TELEMETRY_READ_COST_PER_RECORD;
  let candidateMetaSynthesis = 0;
  let candidateSourceEvaluation = 0;
  const evals: { meta: L3MetaConstructor; learner: LearnerSpec; summary: DistributionSolveSummary }[] = [];
  for (const id of META_CONSTRUCTOR_IDS) {
    const meta = buildMetaConstructor(id, telemetry);
    candidateMetaSynthesis += meta.synthesisCost;
    const learner = synthesizeL2Prime(meta, telemetry);
    const summary = solveDistributions(learner, SOURCE_DISTRIBUTIONS, 0);
    candidateSourceEvaluation += summary.totalCost;
    evals.push({ meta, learner, summary });
  }
  const exactEvals = evals.filter((e) => e.summary.oracleExactCount === e.summary.taskCount);
  const ranked = [...exactEvals].sort(
    (a, b) =>
      a.summary.totalCost - b.summary.totalCost ||
      Number(a.learner.acceptUnverifiedGuess) - Number(b.learner.acceptUnverifiedGuess) ||
      a.meta.metaConstructorId.localeCompare(b.meta.metaConstructorId),
  );
  const winner = ranked[0];
  const candidates: L3CandidateEvaluation[] = evals.map((e) => {
    const exact = e.summary.oracleExactCount === e.summary.taskCount;
    let status: L3CandidateEvaluation["status"];
    let reason = "";
    if (!exact) {
      status = "REJECTED_NOT_ORACLE_EXACT";
      reason = "Source outputs not 100% SHA-256 oracle-exact (" + e.summary.oracleExactCount + "/" + e.summary.taskCount + ")";
    } else if (e.meta.metaConstructorId === winner.meta.metaConstructorId) {
      status = "SELECTED_L3";
    } else {
      status = "REJECTED_NOT_CHEAPEST_EXACT";
      reason = "Oracle-exact but source total cost " + e.summary.totalCost + " exceeds selected " + winner.summary.totalCost;
    }
    return Object.freeze({
      metaConstructorId: e.meta.metaConstructorId,
      metaConstructorSha256: e.meta.metaConstructorSha256,
      synthesizedLearnerId: e.learner.learnerId,
      sourceTaskCount: e.summary.taskCount,
      sourceOracleExactCount: e.summary.oracleExactCount,
      sourceOracleExactPct: e.summary.oracleExactPct,
      sourceConstructionCost: e.summary.constructionCost,
      sourceExecutionCost: e.summary.executionCost,
      sourceTotalCost: e.summary.totalCost,
      status,
      rejectionReason: reason,
    });
  });
  const breakdown: L3ConstructionBreakdown = Object.freeze({
    l2SourceTelemetryRuns: telemetry.telemetryRunConstructionCost + telemetry.telemetryRunExecutionCost,
    sealedTelemetryRead,
    candidateMetaSynthesis,
    candidateSourceEvaluation,
    selectionGate: SELECTION_GATE_COST,
    hiddenOverhead: 0 as const,
  });
  const cL3Construct =
    breakdown.l2SourceTelemetryRuns +
    breakdown.sealedTelemetryRead +
    breakdown.candidateMetaSynthesis +
    breakdown.candidateSourceEvaluation +
    breakdown.selectionGate;
  const selectedLearner = winner.learner;
  const body = {
    contract: M609_CONTRACT,
    milestone: M609_MILESTONE,
    prPosition: M609_PR_POSITION,
    substrate: "CPU_LIVE" as const,
    telemetrySha256: telemetry.telemetrySha256,
    telemetryRecordCount: telemetry.records.length,
    candidates: Object.freeze(candidates),
    rejectedCandidatesPreserved: candidates.filter((c) => c.status !== "SELECTED_L3").length,
    selectedMetaConstructorId: winner.meta.metaConstructorId,
    selectedMetaConstructorSha256: winner.meta.metaConstructorSha256,
    l2PrimeOrderByBucket: Object.freeze(selectedLearner.orderByBucket.map((o) => Object.freeze(o.map((s) => STRATEGY_CATALOG[s])))),
    cL3Construct,
    breakdown,
    breakdownConserved: true,
    selectedSourceOracleExactPct: winner.summary.oracleExactPct,
    verdict: (winner.summary.oracleExactPct === 100 ? "L3_CONSTRUCTED_BY_L2" : "L3_NOT_CONSTRUCTED") as M609Manifest["verdict"],
    honesty: FRONTIER_HONESTY_CONSTANTS,
    honestyFooter: FRONTIER_HONESTY_FOOTER,
  };
  return {
    manifest: Object.freeze({ ...body, m609ManifestSha256: sha256Json(body) }),
    telemetry,
    selected: winner.meta,
  };
}

export function verifyM609Manifest(candidate: unknown): { accepted: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (typeof candidate !== "object" || candidate === null || Array.isArray(candidate)) {
    return { accepted: false, reasons: ["NOT_AN_OBJECT"] };
  }
  const c = candidate as Record<string, unknown>;
  const expected = constructL3FromL2().manifest;
  if (c.m609ManifestSha256 !== expected.m609ManifestSha256) reasons.push("MANIFEST_SHA256_MISMATCH");
  if (c.cL3Construct !== expected.cL3Construct) reasons.push("C_L3_CONSTRUCT_MISMATCH");
  if (c.selectedMetaConstructorId !== expected.selectedMetaConstructorId) reasons.push("SELECTED_L3_MISMATCH");
  if (c.rejectedCandidatesPreserved !== expected.rejectedCandidatesPreserved) reasons.push("REJECTED_CANDIDATES_NOT_PRESERVED");
  const { m609ManifestSha256, ...rest } = c;
  if (sha256Json(rest) !== m609ManifestSha256) reasons.push("BODY_HASH_MISMATCH");
  return { accepted: reasons.length === 0, reasons };
}
