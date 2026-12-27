/**
 * M550 - Executes M_1 on the exact same 4 workloads on CPU_LIVE, verifies every output against the
 * independent SHA-256 oracle (fail-closed on any mismatch) and computes full-cost V_net(M_1) and
 * Successor Advantage (Pass 1, PR 4 of 5, M547-M561 Autonomous Successor Machine Proof).
 *
 *   C_total_N(M_1) = C_construct / N + C_exec(M_1)
 *   V_net_N(M_1)   = VerifiedUsefulComputation(M_1) / C_total_N(M_1)
 *   Successor Advantage_N = (V_net_N(M_1) - V(M_0)) / V(M_0)
 *
 * Horizons: single run N=1 (full construction cost charged to one run) and amortized N=10.
 * The execution-only advantage (construction excluded) is reported for transparency but is never
 * used for promotion. If any M_1 output is not oracle-exact, verified useful computation for that
 * class is 0 and the run is marked ORACLE_MISMATCH_FAIL_CLOSED.
 */
import {
  auditHonesty,
  canonicalSha256,
  deepFreeze,
  isRecord,
  round12,
  SMP_HONESTY_FOOTER,
  SMP_SEQUENCE,
  SUCCESSOR_HONESTY,
  type SmpClassId,
  type SuccessorHonestyBlock,
} from "./m547-workload-and-m0-generator";
import {
  buildM548Manifest,
  deterministicExecutionView,
  executeMachineOnCpuLive,
  type MachineExecutionSummary,
} from "./m548-cpu-live-m0-benchmark";
import { buildM549Manifest, constructM1 } from "./m549-recursive-m1-constructor";

export const M550_CONTRACT = "aethel.successor-machine-proof.m550-m1-execution-and-oracle/1" as const;
export const M550_MILESTONE = "M550" as const;
export const M550_PASS = "PASS_1_M0_TO_M1_CORE_CPU_LIVE_FULL_CONSTRUCTION_COST" as const;
export const M550_PR_POSITION = "Pass 1, PR 4 of 5" as const;
export const M550_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/successor-machine-proof/m550-m1-execution-and-oracle.ts",
  "scripts/check-m550-m1-execution-and-oracle.ts",
]);

export const AMORTIZATION_HORIZONS = Object.freeze([1, 10] as const);

export interface HorizonAdvantage {
  readonly horizonRuns: number;
  readonly amortizedConstructionCost: number;
  readonly cTotalM1: number;
  readonly vNetM1: number;
  readonly successorAdvantage: number;
  readonly netImprovement: boolean;
}

export interface ClassComparison {
  readonly classId: SmpClassId;
  readonly m0Strategy: string;
  readonly m1Strategy: string;
  readonly m0ExecutionCost: number;
  readonly m1ExecutionCost: number;
  readonly executionCostRatioM1OverM0: number;
  readonly m0OutputSha256: string;
  readonly m1OutputSha256: string;
  readonly oracleSha256: string;
  readonly outputsIdenticalAndOracleExact: boolean;
  readonly m0WallClockMedianMs: number;
  readonly m1WallClockMedianMs: number;
}

export interface SuccessorEvaluation {
  readonly vM0: number;
  readonly cExecM0: number;
  readonly cExecM1: number;
  readonly cConstruct: number;
  readonly usefulM0: number;
  readonly usefulM1: number;
  readonly m1AllOracleExact: boolean;
  readonly oracleStatus: "ORACLE_EXACT" | "ORACLE_MISMATCH_FAIL_CLOSED";
  readonly executionOnlySuccessorAdvantage: number;
  readonly horizons: readonly HorizonAdvantage[];
  readonly singleRunN1: HorizonAdvantage;
  readonly amortizedN10: HorizonAdvantage;
  readonly breakEvenRuns: number | null;
  readonly classes: readonly ClassComparison[];
  readonly m1Execution: MachineExecutionSummary;
}

export function horizonAdvantage(
  horizonRuns: number,
  usefulM1: number,
  cConstruct: number,
  cExecM1: number,
  vM0: number,
): HorizonAdvantage {
  const amortized = cConstruct / horizonRuns;
  const cTotal = amortized + cExecM1;
  const vNet = usefulM1 / cTotal;
  const adv = (vNet - vM0) / vM0;
  return Object.freeze({
    horizonRuns,
    amortizedConstructionCost: round12(amortized),
    cTotalM1: round12(cTotal),
    vNetM1: round12(vNet),
    successorAdvantage: round12(adv),
    netImprovement: adv > 0,
  });
}

export function evaluateSuccessor(observeWallClock: boolean): SuccessorEvaluation {
  const m548 = buildM548Manifest();
  const construction = constructM1(false);
  const m0Exec = m548.m0Execution;
  const m1Exec = executeMachineOnCpuLive(construction.m1, observeWallClock);
  const vM0 = m0Exec.value;
  const cConstruct = construction.constructionCost.total;
  const horizons = AMORTIZATION_HORIZONS.map((n) =>
    horizonAdvantage(n, m1Exec.verifiedUsefulComputationTotal, cConstruct, m1Exec.aggregateCost, vM0),
  );
  const classes: ClassComparison[] = m0Exec.classes.map((c0, i) => {
    const c1 = m1Exec.classes[i];
    return Object.freeze({
      classId: c0.classId,
      m0Strategy: c0.strategy,
      m1Strategy: c1.strategy,
      m0ExecutionCost: c0.fiveTerm.total,
      m1ExecutionCost: c1.fiveTerm.total,
      executionCostRatioM1OverM0: round12(c1.fiveTerm.total / c0.fiveTerm.total),
      m0OutputSha256: c0.outputSha256,
      m1OutputSha256: c1.outputSha256,
      oracleSha256: c1.oracleSha256,
      outputsIdenticalAndOracleExact:
        c0.oracleExact && c1.oracleExact && c0.outputSha256 === c1.outputSha256 && c1.outputSha256 === c1.oracleSha256,
      m0WallClockMedianMs: c0.observedWallClockMedianMs,
      m1WallClockMedianMs: c1.observedWallClockMedianMs,
    });
  });
  const saving = m0Exec.aggregateCost - m1Exec.aggregateCost;
  const breakEven = saving > 0 ? Math.ceil(cConstruct / saving) : null;
  const execOnly = (m1Exec.value - vM0) / vM0;
  return deepFreeze({
    vM0,
    cExecM0: m0Exec.aggregateCost,
    cExecM1: m1Exec.aggregateCost,
    cConstruct,
    usefulM0: m0Exec.verifiedUsefulComputationTotal,
    usefulM1: m1Exec.verifiedUsefulComputationTotal,
    m1AllOracleExact: m1Exec.allOracleExact,
    oracleStatus: m1Exec.allOracleExact ? ("ORACLE_EXACT" as const) : ("ORACLE_MISMATCH_FAIL_CLOSED" as const),
    executionOnlySuccessorAdvantage: round12(execOnly),
    horizons,
    singleRunN1: horizons[0],
    amortizedN10: horizons[1],
    breakEvenRuns: breakEven,
    classes,
    m1Execution: m1Exec,
  });
}

export function deterministicEvaluationView(e: SuccessorEvaluation): Record<string, unknown> {
  return {
    vM0: e.vM0,
    cExecM0: e.cExecM0,
    cExecM1: e.cExecM1,
    cConstruct: e.cConstruct,
    usefulM0: e.usefulM0,
    usefulM1: e.usefulM1,
    m1AllOracleExact: e.m1AllOracleExact,
    oracleStatus: e.oracleStatus,
    executionOnlySuccessorAdvantage: e.executionOnlySuccessorAdvantage,
    horizons: e.horizons,
    breakEvenRuns: e.breakEvenRuns,
    classes: e.classes.map((c) => {
      const { m0WallClockMedianMs, m1WallClockMedianMs, ...rest } = c;
      void m0WallClockMedianMs;
      void m1WallClockMedianMs;
      return rest;
    }),
    m1DeterministicExecution: deterministicExecutionView(e.m1Execution),
  };
}

export interface M550Manifest {
  readonly contract: typeof M550_CONTRACT;
  readonly milestone: typeof M550_MILESTONE;
  readonly sequence: typeof SMP_SEQUENCE;
  readonly pass: typeof M550_PASS;
  readonly prPosition: typeof M550_PR_POSITION;
  readonly upstream: Readonly<{ m549ManifestSha256: string; m1MachineSha256: string }>;
  readonly successorEquation: "Successor Advantage = (V(M_1) - V(M_0)) / V(M_0)";
  readonly fullCostEquation: "C_total_N(M_1) = C_construct / N + C_exec(M_1)";
  readonly evaluation: SuccessorEvaluation;
  readonly sameWorkloadsAsM0: boolean;
  readonly deterministicReplayMatch: boolean;
  readonly wallClockExcludedFromDigest: true;
  readonly honesty: SuccessorHonestyBlock;
  readonly honestyFooter: string;
  readonly m550ManifestSha256: string;
}

let cachedM550: M550Manifest | null = null;

export function buildM550ManifestUncached(): M550Manifest {
  const m549 = buildM549Manifest();
  const e = evaluateSuccessor(true);
  const replay = evaluateSuccessor(false);
  const body = {
    contract: M550_CONTRACT,
    milestone: M550_MILESTONE,
    sequence: SMP_SEQUENCE,
    pass: M550_PASS,
    prPosition: M550_PR_POSITION,
    upstream: { m549ManifestSha256: m549.m549ManifestSha256, m1MachineSha256: m549.construction.m1.machineSha256 },
    successorEquation: "Successor Advantage = (V(M_1) - V(M_0)) / V(M_0)" as const,
    fullCostEquation: "C_total_N(M_1) = C_construct / N + C_exec(M_1)" as const,
    evaluationDeterministic: deterministicEvaluationView(e),
    sameWorkloadsAsM0: e.m1Execution.classes.every(
      (c, i) => c.classId === buildM548Manifest().m0Execution.classes[i].classId && c.oracleSha256 === buildM548Manifest().m0Execution.classes[i].oracleSha256,
    ),
    deterministicReplayMatch:
      canonicalSha256(deterministicEvaluationView(e)) === canonicalSha256(deterministicEvaluationView(replay)),
    wallClockExcludedFromDigest: true as const,
    honesty: SUCCESSOR_HONESTY,
    honestyFooter: SMP_HONESTY_FOOTER,
  };
  const m550ManifestSha256 = canonicalSha256(body);
  const { evaluationDeterministic, ...rest } = body;
  void evaluationDeterministic;
  return deepFreeze({ ...rest, evaluation: e, m550ManifestSha256 });
}

export function buildM550Manifest(): M550Manifest {
  if (cachedM550 === null) cachedM550 = buildM550ManifestUncached();
  return cachedM550;
}

export function verifyM550Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  if (!isRecord(candidate.evaluation)) return { accepted: false, rejectionCodes: ["EVALUATION_NOT_OBJECT"] };
  const codes: string[] = [];
  const { m550ManifestSha256, evaluation, ...rest } = candidate;
  const seal = canonicalSha256({ ...rest, evaluationDeterministic: deterministicEvaluationView(evaluation as unknown as SuccessorEvaluation) });
  if (m550ManifestSha256 !== seal) codes.push("MANIFEST_SEAL_MISMATCH");
  const expected = buildM550Manifest();
  if (m550ManifestSha256 !== expected.m550ManifestSha256) codes.push("LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditHonesty(candidate.honesty));
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
