/**
 * M549 - Autonomous recursive builder constructing M_1 = M_0 + delta-A_verified, metering the full
 * construction cost C_construct (synthesis + candidate exploration + oracle checks) on CPU_LIVE
 * (Pass 1, PR 3 of 5, M547-M561 Autonomous Successor Machine Proof).
 *
 * For each Compute/Silicon class the builder synthesizes candidate deltas delta-A from the strategy
 * catalog (every catalog strategy other than the incumbent M_0 strategy). Each candidate is:
 *   1. synthesized (canonical delta descriptor sealed with SHA-256),
 *   2. explored by executing it live on CPU_LIVE on the class workload,
 *   3. checked against the independent SHA-256 oracle.
 * A delta is VERIFIED only when its output is oracle-exact AND its instrumented five-term execution
 * cost is strictly lower than the incumbent. The verified candidate with the lowest cost is applied;
 * ties break by catalog order. Non-verified candidates are preserved with their rejection reason.
 *
 * C_construct charges, with zero hidden overhead:
 *   synthesis    one overhead unit per canonical character of each delta descriptor, plus its seal
 *   exploration  the full five-term cost of every candidate execution, plus the incumbent M_0
 *                baseline executions the builder measures for comparison
 *   oracle       the independent oracle computation and output hashing for every candidate and
 *                every incumbent baseline
 * All construction work runs live on CPU_LIVE; a wall-clock observation of the whole construction is
 * reported but excluded from digests.
 */
import {
  addCost,
  auditHonesty,
  buildM0Genome,
  canonicalSha256,
  createMachineGenome,
  deepFreeze,
  executeStrategy,
  frozenCost,
  generateWorkload,
  independentOracle,
  isRecord,
  sha256Float64,
  SMP_CLASS_IDS,
  SMP_HONESTY_FOOTER,
  SMP_SEQUENCE,
  stableStringify,
  STRATEGY_CATALOG,
  SUCCESSOR_HONESTY,
  totalCost,
  verifyMachineGenome,
  zeroCost,
  type FiveTermCost,
  type MachineGenome,
  type SmpClassId,
  type StrategyMap,
  type SuccessorHonestyBlock,
} from "./m547-workload-and-m0-generator";
import { buildM548Manifest, type FiveTermLedger } from "./m548-cpu-live-m0-benchmark";

export const M549_CONTRACT = "aethel.successor-machine-proof.m549-recursive-m1-constructor/1" as const;
export const M549_MILESTONE = "M549" as const;
export const M549_PASS = "PASS_1_M0_TO_M1_CORE_CPU_LIVE_FULL_CONSTRUCTION_COST" as const;
export const M549_PR_POSITION = "Pass 1, PR 3 of 5" as const;
export const M549_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/successor-machine-proof/m549-recursive-m1-constructor.ts",
  "scripts/check-m549-recursive-m1-constructor.ts",
]);

export type DeltaVerdict = "VERIFIED_APPLIED" | "VERIFIED_NOT_SELECTED" | "REJECTED_NOT_LOWER_COST" | "REJECTED_ORACLE_MISMATCH";

export interface CandidateDeltaRecord {
  readonly deltaId: string;
  readonly classId: SmpClassId;
  readonly fromStrategy: string;
  readonly toStrategy: string;
  readonly deltaSha256: string;
  readonly synthesisCost: number;
  readonly candidateOutputSha256: string;
  readonly oracleSha256: string;
  readonly oracleExact: boolean;
  readonly candidateExecutionCost: FiveTermLedger;
  readonly incumbentExecutionCost: number;
  readonly explorationCost: number;
  readonly oracleCheckCost: number;
  readonly verdict: DeltaVerdict;
  readonly recordSha256: string;
}

export interface ClassConstructionRecord {
  readonly classId: SmpClassId;
  readonly incumbentStrategy: string;
  readonly incumbentExecutionCost: number;
  readonly incumbentBaselineCost: FiveTermLedger;
  readonly selectedStrategy: string;
  readonly selectedExecutionCost: number;
  readonly appliedDeltaId: string | null;
  readonly candidates: readonly CandidateDeltaRecord[];
  readonly recordSha256: string;
}

export interface ConstructionCostBreakdown {
  readonly synthesis: number;
  readonly exploration: number;
  readonly oracleChecks: number;
  readonly total: number;
  readonly explorationFiveTerm: FiveTermLedger;
  readonly oracleFiveTerm: FiveTermLedger;
  readonly candidateExecutions: number;
  readonly incumbentBaselineExecutions: number;
  readonly oracleEvaluations: number;
  readonly hiddenOverhead: 0;
}

export interface ConstructionResult {
  readonly m0: MachineGenome;
  readonly m1: MachineGenome;
  readonly classes: readonly ClassConstructionRecord[];
  readonly constructionCost: ConstructionCostBreakdown;
  readonly appliedDeltaIds: readonly string[];
  readonly observedConstructionWallClockMs: number;
}

function synthesisCostOf(descriptor: Record<string, unknown>): number {
  return stableStringify(descriptor).length + 1;
}

export function constructM1(observeWallClock: boolean): ConstructionResult {
  const started = process.hrtime.bigint();
  const m0 = buildM0Genome();
  const classes: ClassConstructionRecord[] = [];
  const nextStrategies: Record<SmpClassId, string> = { ...m0.strategies };
  const applied: string[] = [];
  let synthesis = 0;
  let exploration = zeroCost();
  let oracle = zeroCost();
  let candidateExecutions = 0;
  let incumbentBaselineExecutions = 0;
  let oracleEvaluations = 0;

  for (const classId of SMP_CLASS_IDS) {
    const w = generateWorkload(classId);
    const incumbent = m0.strategies[classId];
    const base = executeStrategy(w, incumbent);
    const baseOracle = independentOracle(w);
    const baseExact = sha256Float64(base.output) === baseOracle.oracleSha256;
    if (!baseExact) throw new Error("M549: incumbent M_0 strategy not oracle-exact for " + classId);
    const incumbentCost = totalCost(base.cost);
    exploration = addCost(exploration, base.cost);
    oracle = addCost(oracle, baseOracle.oracleCost);
    incumbentBaselineExecutions += 1;
    oracleEvaluations += 1;

    const candidates: CandidateDeltaRecord[] = [];
    for (const toStrategy of STRATEGY_CATALOG[classId]) {
      if (toStrategy === incumbent) continue;
      const descriptor = { classId, fromStrategy: incumbent, toStrategy, parentMachineSha256: m0.machineSha256 };
      const deltaSha256 = canonicalSha256(descriptor);
      const sCost = synthesisCostOf(descriptor);
      synthesis += sCost;
      const res = executeStrategy(w, toStrategy);
      const outSha = sha256Float64(res.output);
      const orc = independentOracle(w);
      candidateExecutions += 1;
      oracleEvaluations += 1;
      exploration = addCost(exploration, res.cost);
      oracle = addCost(oracle, orc.oracleCost);
      const exact = outSha === orc.oracleSha256;
      const candCost = totalCost(res.cost);
      let verdict: DeltaVerdict;
      if (!exact) verdict = "REJECTED_ORACLE_MISMATCH";
      else if (candCost < incumbentCost) verdict = "VERIFIED_NOT_SELECTED";
      else verdict = "REJECTED_NOT_LOWER_COST";
      const body = {
        deltaId: "dA-" + classId + "-" + toStrategy,
        classId,
        fromStrategy: incumbent,
        toStrategy,
        deltaSha256,
        synthesisCost: sCost,
        candidateOutputSha256: outSha,
        oracleSha256: orc.oracleSha256,
        oracleExact: exact,
        candidateExecutionCost: frozenCost(res.cost),
        incumbentExecutionCost: incumbentCost,
        explorationCost: candCost,
        oracleCheckCost: totalCost(orc.oracleCost),
        verdict,
      };
      candidates.push(deepFreeze({ ...body, recordSha256: canonicalSha256(body) }));
    }

    let best: CandidateDeltaRecord | null = null;
    for (const c of candidates) {
      if (c.verdict !== "VERIFIED_NOT_SELECTED") continue;
      if (best === null || c.candidateExecutionCost.total < best.candidateExecutionCost.total) best = c;
    }
    const finalCandidates = candidates.map((c) => {
      if (best !== null && c.deltaId === best.deltaId) {
        const { recordSha256, ...rest } = c;
        void recordSha256;
        const body = { ...rest, verdict: "VERIFIED_APPLIED" as const };
        return deepFreeze({ ...body, recordSha256: canonicalSha256(body) });
      }
      return c;
    });
    const selectedStrategy = best === null ? incumbent : best.toStrategy;
    const selectedExecutionCost = best === null ? incumbentCost : best.candidateExecutionCost.total;
    const appliedDeltaId = best === null ? null : best.deltaId;
    if (appliedDeltaId !== null) applied.push(appliedDeltaId);
    nextStrategies[classId] = selectedStrategy;
    const body = {
      classId,
      incumbentStrategy: incumbent,
      incumbentExecutionCost: incumbentCost,
      incumbentBaselineCost: frozenCost(base.cost),
      selectedStrategy,
      selectedExecutionCost,
      appliedDeltaId,
      candidates: finalCandidates,
    };
    classes.push(deepFreeze({ ...body, recordSha256: canonicalSha256(body) }));
  }

  const m1 = createMachineGenome(1, nextStrategies as StrategyMap, m0.machineSha256, applied);
  const explorationTotal = totalCost(exploration);
  const oracleTotal = totalCost(oracle);
  const observed = observeWallClock ? Math.round(Number(process.hrtime.bigint() - started) / 1e3) / 1e3 : 0;
  return deepFreeze({
    m0,
    m1,
    classes,
    constructionCost: {
      synthesis,
      exploration: explorationTotal,
      oracleChecks: oracleTotal,
      total: synthesis + explorationTotal + oracleTotal,
      explorationFiveTerm: frozenCost(exploration),
      oracleFiveTerm: frozenCost(oracle),
      candidateExecutions,
      incumbentBaselineExecutions,
      oracleEvaluations,
      hiddenOverhead: 0 as const,
    },
    appliedDeltaIds: applied,
    observedConstructionWallClockMs: observed,
  });
}

export function deterministicConstructionView(r: ConstructionResult): Record<string, unknown> {
  return {
    m0MachineSha256: r.m0.machineSha256,
    m1: r.m1,
    classes: r.classes,
    constructionCost: r.constructionCost,
    appliedDeltaIds: r.appliedDeltaIds,
  };
}

export interface M549Manifest {
  readonly contract: typeof M549_CONTRACT;
  readonly milestone: typeof M549_MILESTONE;
  readonly sequence: typeof SMP_SEQUENCE;
  readonly pass: typeof M549_PASS;
  readonly prPosition: typeof M549_PR_POSITION;
  readonly upstream: Readonly<{ m548ManifestSha256: string; m0IdentitySha256: string }>;
  readonly recursionRule: "M_1 = M_0 + delta-A_verified";
  readonly deltaVerificationRule: string;
  readonly construction: ConstructionResult;
  readonly m1GenomeVerified: boolean;
  readonly m1ParentMatchesM0: boolean;
  readonly cConstruct: number;
  readonly deterministicReplayMatch: boolean;
  readonly wallClockExcludedFromDigest: true;
  readonly honesty: SuccessorHonestyBlock;
  readonly honestyFooter: string;
  readonly m549ManifestSha256: string;
}

export const DELTA_VERIFICATION_RULE =
  "delta-A is VERIFIED only when the candidate output SHA-256 equals the independent oracle SHA-256 and its instrumented CPU_LIVE five-term execution cost is strictly lower than the incumbent M_0 strategy; the lowest-cost verified candidate per class is applied (catalog-order tie break). Rejected candidates are preserved with their reason." as const;

let cachedM549: M549Manifest | null = null;

export function buildM549ManifestUncached(): M549Manifest {
  const m548 = buildM548Manifest();
  const c = constructM1(true);
  const replay = constructM1(false);
  const body = {
    contract: M549_CONTRACT,
    milestone: M549_MILESTONE,
    sequence: SMP_SEQUENCE,
    pass: M549_PASS,
    prPosition: M549_PR_POSITION,
    upstream: { m548ManifestSha256: m548.m548ManifestSha256, m0IdentitySha256: m548.upstream.m0IdentitySha256 },
    recursionRule: "M_1 = M_0 + delta-A_verified" as const,
    deltaVerificationRule: DELTA_VERIFICATION_RULE,
    constructionDeterministic: deterministicConstructionView(c),
    m1GenomeVerified: verifyMachineGenome(c.m1).ok,
    m1ParentMatchesM0: c.m1.parentMachineSha256 === c.m0.machineSha256,
    cConstruct: c.constructionCost.total,
    deterministicReplayMatch:
      canonicalSha256(deterministicConstructionView(c)) === canonicalSha256(deterministicConstructionView(replay)),
    wallClockExcludedFromDigest: true as const,
    honesty: SUCCESSOR_HONESTY,
    honestyFooter: SMP_HONESTY_FOOTER,
  };
  const m549ManifestSha256 = canonicalSha256(body);
  const { constructionDeterministic, ...rest } = body;
  void constructionDeterministic;
  return deepFreeze({ ...rest, construction: c, m549ManifestSha256 });
}

export function buildM549Manifest(): M549Manifest {
  if (cachedM549 === null) cachedM549 = buildM549ManifestUncached();
  return cachedM549;
}

export function verifyM549Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  if (!isRecord(candidate.construction)) return { accepted: false, rejectionCodes: ["CONSTRUCTION_NOT_OBJECT"] };
  const codes: string[] = [];
  const { m549ManifestSha256, construction, ...rest } = candidate;
  const seal = canonicalSha256({ ...rest, constructionDeterministic: deterministicConstructionView(construction as unknown as ConstructionResult) });
  if (m549ManifestSha256 !== seal) codes.push("MANIFEST_SEAL_MISMATCH");
  const expected = buildM549Manifest();
  if (m549ManifestSha256 !== expected.m549ManifestSha256) codes.push("LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditHonesty(candidate.honesty));
  if (candidate.cConstruct !== expected.cConstruct) codes.push("C_CONSTRUCT_MISMATCH");
  if (candidate.m1GenomeVerified !== true) codes.push("M1_GENOME_INVALID");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
