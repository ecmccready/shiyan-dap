/**
 * M548 - Live CPU_LIVE execution of baseline machine M_0 across all 4 Compute/Silicon workloads,
 * verified by the independent SHA-256 oracle, with five-term cost accounting producing V(M_0)
 * (Pass 1, PR 2 of 5, M547-M561 Autonomous Successor Machine Proof).
 *
 * For each class the M_0 strategy is executed live on CPU_LIVE. The output SHA-256 must equal the
 * independent oracle SHA-256; verified useful computation is 1 only when exact, else 0.
 *
 *   Value = VerifiedUsefulComputation / (Compute + Memory + Network + Coordination + Overhead)
 *   V(M_0) = (sum of verified useful computation over 4 classes) / (sum of five-term costs over 4 classes)
 *
 * The five-term ledger is counted in instrumented operation units during the live CPU execution and is
 * bit-deterministic. Live wall-clock medians are also observed on CPU_LIVE and reported, but excluded
 * from every digest because wall-clock time is not bit-deterministic.
 */
import {
  addCost,
  auditHonesty,
  buildM0Genome,
  buildM547Manifest,
  canonicalSha256,
  deepFreeze,
  executeStrategy,
  FIVE_TERM_NAMES,
  frozenCost,
  generateWorkload,
  independentOracle,
  isRecord,
  M547_MILESTONE,
  observeWallClockMs,
  round12,
  sha256Float64,
  SMP_CLASS_IDS,
  SMP_HONESTY_FOOTER,
  SMP_SEQUENCE,
  SUCCESSOR_HONESTY,
  totalCost,
  zeroCost,
  type FiveTermCost,
  type FiveTermName,
  type MachineGenome,
  type SmpClassId,
  type SuccessorHonestyBlock,
} from "./m547-workload-and-m0-generator";

export const M548_CONTRACT = "aethel.successor-machine-proof.m548-cpu-live-m0-benchmark/1" as const;
export const M548_MILESTONE = "M548" as const;
export const M548_PASS = "PASS_1_M0_TO_M1_CORE_CPU_LIVE_FULL_CONSTRUCTION_COST" as const;
export const M548_PR_POSITION = "Pass 1, PR 2 of 5" as const;
export const M548_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/successor-machine-proof/m548-cpu-live-m0-benchmark.ts",
  "scripts/check-m548-cpu-live-m0-benchmark.ts",
]);

export const WALL_CLOCK_REPEATS = 5 as const;

export interface FiveTermLedger extends FiveTermCost {
  readonly total: number;
}

export interface ClassExecutionRecord {
  readonly classId: SmpClassId;
  readonly strategy: string;
  readonly substrate: "CPU_LIVE";
  readonly outputSha256: string;
  readonly oracleSha256: string;
  readonly oracleExact: boolean;
  readonly verifiedUsefulComputation: 0 | 1;
  readonly fiveTerm: FiveTermLedger;
  readonly classValue: number;
  readonly dominantTerm: FiveTermName;
  readonly messages: number;
  readonly observedWallClockMedianMs: number;
  readonly recordSha256: string;
}

export interface MachineExecutionSummary {
  readonly machineId: string;
  readonly machineSha256: string;
  readonly generation: number;
  readonly classes: readonly ClassExecutionRecord[];
  readonly aggregateFiveTerm: FiveTermLedger;
  readonly verifiedUsefulComputationTotal: number;
  readonly aggregateCost: number;
  readonly value: number;
  readonly allOracleExact: boolean;
  readonly observedWallClockMedianMsTotal: number;
}

export function dominantTermOf(c: FiveTermCost): FiveTermName {
  let best: FiveTermName = "compute";
  for (const t of FIVE_TERM_NAMES) if (c[t] > c[best]) best = t;
  return best;
}

/** Executes every class strategy of a machine live on CPU_LIVE and verifies each output against the oracle. */
export function executeMachineOnCpuLive(machine: MachineGenome, observeWallClock: boolean): MachineExecutionSummary {
  const classes: ClassExecutionRecord[] = [];
  let agg = zeroCost();
  let useful = 0;
  let wall = 0;
  for (const classId of SMP_CLASS_IDS) {
    const w = generateWorkload(classId);
    const strategy = machine.strategies[classId];
    const res = executeStrategy(w, strategy);
    const outputSha256 = sha256Float64(res.output);
    const oracle = independentOracle(w);
    const oracleExact = outputSha256 === oracle.oracleSha256;
    const vuc: 0 | 1 = oracleExact ? 1 : 0;
    const total = totalCost(res.cost);
    const observed = observeWallClock ? observeWallClockMs(w, strategy, WALL_CLOCK_REPEATS) : 0;
    const body = {
      classId,
      strategy,
      substrate: "CPU_LIVE" as const,
      outputSha256,
      oracleSha256: oracle.oracleSha256,
      oracleExact,
      verifiedUsefulComputation: vuc,
      fiveTerm: frozenCost(res.cost),
      classValue: round12(vuc / total),
      dominantTerm: dominantTermOf(res.cost),
      messages: res.messages,
    };
    classes.push(deepFreeze({ ...body, observedWallClockMedianMs: observed, recordSha256: canonicalSha256(body) }));
    agg = addCost(agg, res.cost);
    useful += vuc;
    wall += observed;
  }
  const aggregateCost = totalCost(agg);
  return deepFreeze({
    machineId: machine.machineId,
    machineSha256: machine.machineSha256,
    generation: machine.generation,
    classes,
    aggregateFiveTerm: frozenCost(agg),
    verifiedUsefulComputationTotal: useful,
    aggregateCost,
    value: round12(useful / aggregateCost),
    allOracleExact: classes.every((c) => c.oracleExact),
    observedWallClockMedianMsTotal: Math.round(wall * 1e6) / 1e6,
  });
}

/** Deterministic projection of an execution summary (wall-clock observations removed). */
export function deterministicExecutionView(s: MachineExecutionSummary): Record<string, unknown> {
  return {
    machineId: s.machineId,
    machineSha256: s.machineSha256,
    generation: s.generation,
    classes: s.classes.map((c) => ({
      classId: c.classId,
      strategy: c.strategy,
      outputSha256: c.outputSha256,
      oracleSha256: c.oracleSha256,
      oracleExact: c.oracleExact,
      verifiedUsefulComputation: c.verifiedUsefulComputation,
      fiveTerm: c.fiveTerm,
      classValue: c.classValue,
      dominantTerm: c.dominantTerm,
      messages: c.messages,
      recordSha256: c.recordSha256,
    })),
    aggregateFiveTerm: s.aggregateFiveTerm,
    verifiedUsefulComputationTotal: s.verifiedUsefulComputationTotal,
    aggregateCost: s.aggregateCost,
    value: s.value,
    allOracleExact: s.allOracleExact,
  };
}

export interface M548Manifest {
  readonly contract: typeof M548_CONTRACT;
  readonly milestone: typeof M548_MILESTONE;
  readonly sequence: typeof SMP_SEQUENCE;
  readonly pass: typeof M548_PASS;
  readonly prPosition: typeof M548_PR_POSITION;
  readonly upstream: Readonly<{ milestone: typeof M547_MILESTONE; m547ManifestSha256: string; m0IdentitySha256: string }>;
  readonly valueEquation: "Value = VerifiedUsefulComputation / (Compute + Memory + Network + Coordination + Overhead)";
  readonly costLedgerBasis: "CPU_LIVE_INSTRUMENTED_OPERATION_UNITS";
  readonly m0Execution: MachineExecutionSummary;
  readonly vM0: number;
  readonly cExecM0: number;
  readonly m0AllOracleExact: boolean;
  readonly deterministicReplayMatch: boolean;
  readonly wallClockExcludedFromDigest: true;
  readonly honesty: SuccessorHonestyBlock;
  readonly honestyFooter: string;
  readonly m548ManifestSha256: string;
}

let cachedM548: M548Manifest | null = null;

export function buildM548ManifestUncached(): M548Manifest {
  const m547 = buildM547Manifest();
  const m0 = buildM0Genome();
  const exec = executeMachineOnCpuLive(m0, true);
  const replay = executeMachineOnCpuLive(m0, false);
  const body = {
    contract: M548_CONTRACT,
    milestone: M548_MILESTONE,
    sequence: SMP_SEQUENCE,
    pass: M548_PASS,
    prPosition: M548_PR_POSITION,
    upstream: {
      milestone: M547_MILESTONE,
      m547ManifestSha256: m547.m547ManifestSha256,
      m0IdentitySha256: m547.m0IdentitySha256,
    },
    valueEquation: "Value = VerifiedUsefulComputation / (Compute + Memory + Network + Coordination + Overhead)" as const,
    costLedgerBasis: "CPU_LIVE_INSTRUMENTED_OPERATION_UNITS" as const,
    m0DeterministicExecution: deterministicExecutionView(exec),
    vM0: exec.value,
    cExecM0: exec.aggregateCost,
    m0AllOracleExact: exec.allOracleExact,
    deterministicReplayMatch:
      canonicalSha256(deterministicExecutionView(exec)) === canonicalSha256(deterministicExecutionView(replay)),
    wallClockExcludedFromDigest: true as const,
    honesty: SUCCESSOR_HONESTY,
    honestyFooter: SMP_HONESTY_FOOTER,
  };
  const m548ManifestSha256 = canonicalSha256(body);
  const { m0DeterministicExecution, ...rest } = body;
  void m0DeterministicExecution;
  return deepFreeze({ ...rest, m0Execution: exec, m548ManifestSha256 });
}

export function buildM548Manifest(): M548Manifest {
  if (cachedM548 === null) cachedM548 = buildM548ManifestUncached();
  return cachedM548;
}

function m548SealBody(m: Record<string, unknown>): Record<string, unknown> {
  const { m548ManifestSha256, m0Execution, ...rest } = m;
  void m548ManifestSha256;
  return { ...rest, m0DeterministicExecution: deterministicExecutionView(m0Execution as MachineExecutionSummary) };
}

export function verifyM548Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  const codes: string[] = [];
  if (!isRecord(candidate.m0Execution)) return { accepted: false, rejectionCodes: ["M0_EXECUTION_NOT_OBJECT"] };
  const seal = canonicalSha256(m548SealBody(candidate));
  if (candidate.m548ManifestSha256 !== seal) codes.push("MANIFEST_SEAL_MISMATCH");
  const expected = buildM548Manifest();
  if (candidate.m548ManifestSha256 !== expected.m548ManifestSha256) codes.push("LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditHonesty(candidate.honesty));
  if (candidate.m0AllOracleExact !== true) codes.push("M0_NOT_ORACLE_EXACT");
  if (candidate.vM0 !== expected.vM0) codes.push("V_M0_MISMATCH");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
