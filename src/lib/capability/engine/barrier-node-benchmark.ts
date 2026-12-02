/**
 * BarrierNode v1 benchmark. The preregistration hash is sealed before either arm runs.
 * Arm C invokes Adaptive v4's verified-memory execution without editing Adaptive v4.
 * Arm E runs that same execution plus the isolated BarrierNode module.
 * Software operation counts stay separate from hardware-simulation microseconds.
 * Read-only with respect to the Level 4 plant and the frozen fixtures.
 */
import type { AdaptiveAction, AdaptiveDepth, ProblemDescription } from "./tetrahedral/adaptive";
import {
  ADJUST_RULE_V3,
  INPUT_RULE_V3,
  adjustDepthV3,
  observeGroups,
  selectInitialDepthV3,
} from "./tetrahedral/adaptive-v3";
import type { ViewPoint } from "./tetrahedral/adaptive-v3";
import { sha256Text, seal, stableJson } from "./hash";
import { STATUS_LABEL } from "./tetrahedral/benchmark";
import { OpCounter } from "./tetrahedral/geometry";
import type { StrategyId } from "./tetrahedral/cell";
import { CALIBRATION_LABELS, DepthEvaluator, PROTOTYPES, WIRING_RULE } from "./tetrahedral/regime-runner";
import { CLEAN_EPSILONS, COUPLED_PATTERNS, HIERARCHICAL_PATTERNS } from "./tetrahedral/regime-suite";
import {
  CLEAN_COPIES,
  COUPLED_COPIES,
  FRESH_SEEDS,
  STREAM_ORDER,
  STREAM_PASSES,
  buildBarrierStream,
  type BarrierStreamTask,
} from "./barrier-node-suite";
import {
  VerifiedMemory,
  liveWeights,
  matchResidual,
  matchWeights,
  runLocalDepth,
  screenHit,
  signatureParts,
} from "./tetrahedral/verified-memory";
import {
  ACCOUNTING_SCOPE,
  BARRIER_DECLARED,
  BARRIER_RULE,
  COST_RULE,
  COUPLING_RULE,
  LEVERAGE_FORMULA,
  LOOP_COST_RULE,
  LOOP_RULE,
  MEMORY_RULE,
  MODULATION_RULE,
  RELATION_RULE,
  SUCCESS_CONDITION,
  SYSTEM_MODEL_RULE,
  Y_RULE,
  admitModulation,
  demonstrateBarrierNode,
  readOnlySystemIdentity,
  runContractingBarrier,
  storedVoteDisagreement,
  verifyStoredPrediction,
  type BarrierTrace,
} from "./barrier-node";

export const BARRIER_FIXTURE_PATH = "fixtures/capability/barrier-node-v1.json";
export const BARRIER_PREREG_PATH = "fixtures/capability/barrier-node-v1-prereg.json";
export const BARRIER_REPLAY_COMMAND = "npm run capability:barrier-node-benchmark";
export const BARRIER_CHECK_COMMAND = "npm run check:barrier-node-v1";
export const BARRIER_CRITICAL_PATH_LABEL =
  "modeled parallel critical path across the active cells in software simulation, not hardware wall time. Memory store, retrieve, and verify operations and BarrierNode loop operations are serial and are included on this path.";

export { LEVERAGE_FORMULA, SUCCESS_CONDITION };

export type LeverageVerdict = "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";

type Mode = "C" | "E";

type Runnable = {
  readonly taskId: string;
  readonly seed: number;
  readonly groups: readonly (readonly ViewPoint[])[];
  readonly reference: StrategyId;
};

type Machines = {
  readonly 1: DepthEvaluator;
  readonly 2: DepthEvaluator;
  readonly 3: DepthEvaluator;
};

type TaskRun = {
  readonly verifiedSuccess: boolean;
  readonly probeRejected: boolean;
  readonly votes: readonly StrategyId[];
  readonly predicted: StrategyId;
  readonly finalL: AdaptiveDepth;
  readonly initialL: AdaptiveDepth;
  readonly action: AdaptiveAction;
};

export type BarrierRow = {
  readonly taskId: string;
  readonly seed: number;
  readonly pass: number;
  readonly signature: string;
  readonly reused: boolean;
  readonly stored: boolean;
  readonly fallback: boolean;
  readonly modulated: boolean;
  readonly verified: boolean;
  readonly probeRejected: boolean;
  readonly base: number;
  readonly verification: number;
  readonly coordination: number;
  readonly memoryStore: number;
  readonly memoryRetrieve: number;
  readonly memoryVerify: number;
  readonly barrierLoopOps: number;
  readonly sequential: number;
  readonly candidateX: number | null;
  readonly barrierIterations: number;
  readonly barrierConverged: boolean;
};

type HalfStats = {
  readonly tasks: number;
  readonly verified_useful_outcomes: number;
  readonly probes_rejected: number;
  readonly sequential_operations: number;
  readonly sequential_operations_per_verified_useful_outcome: number | null;
  readonly reused_experience: number;
  readonly barrier_loop_operations: number;
};

type ArmColumn = {
  readonly id: Mode;
  readonly name: string;
  readonly barrier: boolean;
  readonly base_operations: number;
  readonly verification_operations: number;
  readonly coordination_operations: number;
  readonly memory_store_operations: number;
  readonly memory_retrieve_operations: number;
  readonly memory_verify_operations: number;
  readonly barrier_loop_operations: number;
  readonly sequential_total_operations: number;
  readonly modeled_parallel_critical_path_operations: number;
  readonly verified_useful_outcomes: number;
  readonly tasks: number;
  readonly probes_rejected: number;
  readonly verified_useful_outcomes_per_1000_sequential_operations: number | null;
  readonly sequential_operations_per_verified_useful_outcome: number | null;
  readonly critical_path_operations_per_verified_useful_outcome: number | null;
  readonly early_half: HalfStats;
  readonly late_half: HalfStats;
};

function round6(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function perOutcome(sequential: number, verified: number): number | null {
  return verified === 0 ? null : round6(sequential / verified);
}

function perThousand(verified: number, sequential: number): number | null {
  return sequential === 0 ? null : round6((verified / sequential) * 1000);
}

export function leverageVerdict(input: {
  readonly tasks: number;
  readonly verifiedC: number;
  readonly sequentialC: number;
  readonly verifiedE: number;
  readonly sequentialE: number;
  readonly probesC: number;
  readonly probesE: number;
  readonly costsCounted: boolean;
}): { readonly leverageRatio: number | null; readonly verdict: LeverageVerdict } {
  if (input.tasks <= 0 || input.sequentialC <= 0 || input.sequentialE <= 0 || input.verifiedC <= 0) {
    return { leverageRatio: null, verdict: "INSUFFICIENT_EVIDENCE" };
  }
  const leverageRatio = (input.verifiedE / input.sequentialE) / (input.verifiedC / input.sequentialC);
  const probesOk = input.probesC === input.tasks && input.probesE === input.tasks;
  const met = leverageRatio > 1
    && input.verifiedE >= input.verifiedC
    && input.verifiedE === input.tasks
    && probesOk
    && input.costsCounted;
  return { leverageRatio, verdict: met ? "MET" : "NOT MET" };
}

function runnableOf(task: BarrierStreamTask): Runnable {
  return { taskId: task.taskId, seed: task.seed, groups: task.groups, reference: task.reference };
}

function runAdaptiveTask(
  task: Runnable,
  machines: Machines,
  observed: { readonly problem: ProblemDescription; readonly base: number },
): { readonly run: TaskRun; readonly base: number; readonly verification: number; readonly coordination: number; readonly critical: number } {
  const initialL = selectInitialDepthV3(observed.problem);
  const intermediate = machines[initialL].run(task.groups, task.seed, task.reference);
  const decision = adjustDepthV3(initialL, observed.problem, {
    verified: intermediate.verified,
    probeRejected: intermediate.probeRejected,
    disagreement: intermediate.disagreement,
    gateErrors: intermediate.gateErrors,
  });
  if (decision.initialL !== initialL) throw new Error("initial depth changed inside the adjustment");
  const final = decision.finalL === initialL ? intermediate : machines[decision.finalL].run(task.groups, task.seed, task.reference);
  const rerun = final === intermediate ? 0 : 1;
  return {
    base: observed.base + intermediate.baseOperations + rerun * final.baseOperations,
    verification: intermediate.verificationOperations + rerun * final.verificationOperations,
    coordination: intermediate.coordinationOperations + rerun * final.coordinationOperations,
    critical: intermediate.criticalPathOperations + rerun * final.criticalPathOperations,
    run: {
      verifiedSuccess: final.verifiedSuccess,
      probeRejected: intermediate.probeRejected && final.probeRejected,
      votes: final.votes,
      predicted: final.predicted,
      finalL: decision.finalL,
      initialL,
      action: decision.action,
    },
  };
}

// RUNNER_START
function runArm(tasks: readonly Runnable[], mode: Mode) {
  const prefix = mode === "C" ? "arm-c" : "arm-e";
  const machines: Machines = {
    1: new DepthEvaluator(1, `${prefix}-l1`),
    2: new DepthEvaluator(2, `${prefix}-l2`),
    3: new DepthEvaluator(3, `${prefix}-l3`),
  };
  const memory = new VerifiedMemory();
  const setupBase = machines[1].setupBase + machines[2].setupBase + machines[3].setupBase;
  const setupVerification = machines[1].setupVerification + machines[2].setupVerification + machines[3].setupVerification;
  const setupCoordination = machines[1].setupCoordination + machines[2].setupCoordination + machines[3].setupCoordination;
  const setupCritical = Math.max(machines[1].setupCritical, machines[2].setupCritical, machines[3].setupCritical);
  let base = setupBase;
  let verification = setupVerification;
  let coordination = setupCoordination;
  let critical = setupCritical;
  let memoryStore = 0;
  let memoryRetrieve = 0;
  let memoryVerify = 0;
  let barrierLoop = 0;
  const rows: BarrierRow[] = [];
  const finals: AdaptiveDepth[] = [];
  let canonical: BarrierTrace | null = null;

  for (const task of tasks) {
    const observed = new OpCounter();
    const problem = observeGroups(task.groups, 1, observed);
    const initialL = selectInitialDepthV3(problem);
    const parts = signatureParts(task.groups, problem);
    const retrieval = memory.retrieve(parts);
    let barrierLoopOps = 0;
    let candidateX: number | null = null;
    let barrierIterations = 0;
    let barrierConverged = false;
    let admission = { admit: false, operations: 0 };
    if (mode === "E") {
      const trace = runContractingBarrier();
      admission = admitModulation(trace);
      if (!canonical) canonical = trace;
      barrierLoopOps = trace.loopOps + admission.operations;
      if (barrierLoopOps !== BARRIER_DECLARED.expectedBarrierLoopOpsPerTask) {
        throw new Error("barrier loop cost drifted from the pre-registered count");
      }
      candidateX = trace.x;
      barrierIterations = trace.iterations;
      barrierConverged = trace.converged;
    }

    let taskBase = observed.base;
    let taskVerification = 0;
    let taskCoordination = 0;
    let taskCritical = 0;
    let taskStore = 0;
    let taskVerify = 0;
    let reused = false;
    let fallback = false;
    let modulated = false;
    let run: TaskRun;

    const full = (): TaskRun => {
      const executed = runAdaptiveTask(task, machines, { problem, base: 0 });
      taskBase += executed.base;
      taskVerification += executed.verification;
      taskCoordination += executed.coordination;
      taskCritical += executed.critical;
      return executed.run;
    };

    if (retrieval.record) {
      const screen = screenHit(retrieval.record, parts, initialL);
      taskVerify += screen.operations;
      if (screen.proceed) {
        const weights = matchWeights(retrieval.record, liveWeights(machines[retrieval.record.depth]));
        taskVerify += weights.operations;
        if (!weights.match) {
          fallback = true;
          run = full();
        } else if (mode === "E" && admission.admit) {
          const gateCell = machines[retrieval.record.depth].cells[0];
          if (!gateCell) throw new Error("missing evidence cell");
          const gate = verifyStoredPrediction(gateCell, retrieval.record.predicted, task.reference);
          taskVerification += gate.operations;
          taskCritical += gate.operations;
          const split = storedVoteDisagreement(retrieval.record.votes);
          taskVerify += split.operations;
          const decision = adjustDepthV3(initialL, problem, {
            verified: gate.verified,
            probeRejected: gate.probeRejected,
            disagreement: split.split,
            gateErrors: gate.gateErrors,
          });
          if (gate.verifiedSuccess && decision.action === "hold" && decision.finalL === retrieval.record.depth) {
            reused = true;
            modulated = true;
            run = {
              verifiedSuccess: true,
              probeRejected: gate.probeRejected,
              votes: retrieval.record.votes,
              predicted: retrieval.record.predicted,
              finalL: decision.finalL,
              initialL,
              action: decision.action,
            };
          } else {
            fallback = true;
            run = full();
          }
        } else {
          const local = runLocalDepth(machines[retrieval.record.depth], task.groups, task.seed, task.reference);
          const residual = matchResidual(retrieval.record, local.votes, local.predicted);
          taskVerify += residual.operations;
          if (!residual.match) throw new Error(`local classifier drifted on ${task.taskId}`);
          const decision = adjustDepthV3(initialL, problem, {
            verified: local.verified,
            probeRejected: local.probeRejected,
            disagreement: local.disagreement,
            gateErrors: local.gateErrors,
          });
          if (!local.verifiedSuccess || decision.action !== "hold" || decision.finalL !== retrieval.record.depth) {
            throw new Error(`verified memory did not reproduce the held outcome on ${task.taskId}`);
          }
          reused = true;
          taskBase += local.baseOperations;
          taskVerification += local.verificationOperations;
          taskCritical += local.criticalPathOperations;
          run = {
            verifiedSuccess: local.verifiedSuccess,
            probeRejected: local.probeRejected,
            votes: local.votes,
            predicted: local.predicted,
            finalL: decision.finalL,
            initialL,
            action: decision.action,
          };
        }
      } else {
        fallback = true;
        run = full();
      }
    } else {
      run = full();
    }

    if (!run.probeRejected) throw new Error(`an unverified probe was accepted on ${task.taskId}`);
    let stored = false;
    if (!retrieval.record && run.verifiedSuccess && run.probeRejected) {
      const machine = machines[run.finalL];
      const written = memory.store({
        parts,
        depth: run.finalL,
        weights: liveWeights(machine),
        votes: run.votes,
        predicted: run.predicted,
        reusable: run.action === "hold" && run.initialL === run.finalL,
        verifiedSuccess: run.verifiedSuccess,
        probeRejected: run.probeRejected,
      });
      if (!written.stored) throw new Error(`verified experience was refused on ${task.taskId}`);
      stored = true;
      taskStore += written.operations;
    }
    if (reused && !run.verifiedSuccess) throw new Error(`reused unverified experience on ${task.taskId}`);
    if (modulated && !barrierConverged) throw new Error(`modulation without a converged barrier on ${task.taskId}`);
    const taskSequential = taskBase + taskVerification + taskCoordination + taskStore + retrieval.operations + taskVerify + barrierLoopOps;
    base += taskBase;
    verification += taskVerification;
    coordination += taskCoordination;
    memoryStore += taskStore;
    memoryRetrieve += retrieval.operations;
    memoryVerify += taskVerify;
    barrierLoop += barrierLoopOps;
    critical += taskCritical + taskStore + retrieval.operations + taskVerify + barrierLoopOps;
    rows.push({
      taskId: task.taskId,
      seed: task.seed,
      pass: 0,
      signature: parts.join(","),
      reused,
      stored,
      fallback,
      modulated,
      verified: run.verifiedSuccess,
      probeRejected: run.probeRejected,
      base: taskBase,
      verification: taskVerification,
      coordination: taskCoordination,
      memoryStore: taskStore,
      memoryRetrieve: retrieval.operations,
      memoryVerify: taskVerify,
      barrierLoopOps,
      sequential: taskSequential,
      candidateX,
      barrierIterations,
      barrierConverged,
    });
    finals.push(run.finalL);
  }

  return {
    id: mode,
    name: mode === "C" ? "Adaptive v4" : "Adaptive v4 + BarrierNode",
    setupSequential: setupBase + setupVerification + setupCoordination,
    setupCritical,
    base,
    verification,
    coordination,
    critical,
    memoryStore,
    memoryRetrieve,
    memoryVerify,
    barrierLoop,
    rows,
    finals,
    memorySize: memory.size,
    canonical,
  };
}
// RUNNER_END

function halfStats(rows: readonly BarrierRow[], start: number, end: number, setupSequential: number): HalfStats {
  let sequential = start === 0 ? setupSequential : 0;
  let verified = 0;
  let probes = 0;
  let reused = 0;
  let barrier = 0;
  for (let index = start; index < end; index += 1) {
    const row = rows[index];
    if (!row) throw new Error("missing half row");
    sequential += row.sequential;
    if (row.verified) verified += 1;
    if (row.probeRejected) probes += 1;
    if (row.reused) reused += 1;
    barrier += row.barrierLoopOps;
  }
  return {
    tasks: end - start,
    verified_useful_outcomes: verified,
    probes_rejected: probes,
    sequential_operations: sequential,
    sequential_operations_per_verified_useful_outcome: perOutcome(sequential, verified),
    reused_experience: reused,
    barrier_loop_operations: barrier,
  };
}

function columnOf(arm: {
  id: Mode;
  name: string;
  setupSequential: number;
  base: number;
  verification: number;
  coordination: number;
  critical: number;
  memoryStore: number;
  memoryRetrieve: number;
  memoryVerify: number;
  barrierLoop: number;
  rows: readonly BarrierRow[];
}, barrier: boolean): ArmColumn {
  const sequential = arm.base + arm.verification + arm.coordination + arm.memoryStore + arm.memoryRetrieve + arm.memoryVerify + arm.barrierLoop;
  const verified = arm.rows.filter((row) => row.verified).length;
  const probes = arm.rows.filter((row) => row.probeRejected).length;
  const half = Math.floor(arm.rows.length / 2);
  const taskSequential = arm.rows.reduce((sum, row) => sum + row.sequential, 0);
  const taskBarrier = arm.rows.reduce((sum, row) => sum + row.barrierLoopOps, 0);
  if (taskSequential + arm.setupSequential !== sequential) throw new Error(`${arm.id} sequential total does not match its tasks plus setup`);
  if (taskBarrier !== arm.barrierLoop) throw new Error(`${arm.id} barrier loop total does not match its tasks`);
  return {
    id: arm.id,
    name: arm.name,
    barrier,
    base_operations: arm.base,
    verification_operations: arm.verification,
    coordination_operations: arm.coordination,
    memory_store_operations: arm.memoryStore,
    memory_retrieve_operations: arm.memoryRetrieve,
    memory_verify_operations: arm.memoryVerify,
    barrier_loop_operations: arm.barrierLoop,
    sequential_total_operations: sequential,
    modeled_parallel_critical_path_operations: arm.critical,
    verified_useful_outcomes: verified,
    tasks: arm.rows.length,
    probes_rejected: probes,
    verified_useful_outcomes_per_1000_sequential_operations: perThousand(verified, sequential),
    sequential_operations_per_verified_useful_outcome: perOutcome(sequential, verified),
    critical_path_operations_per_verified_useful_outcome: perOutcome(arm.critical, verified),
    early_half: halfStats(arm.rows, 0, half, arm.setupSequential),
    late_half: halfStats(arm.rows, half, arm.rows.length, 0),
  };
}

export function preregistrationPolicy() {
  return {
    arms: [
      { id: "C", name: "Adaptive v4", barrier: false },
      { id: "E", name: "Adaptive v4 + BarrierNode", barrier: true },
    ],
    coupling_rule: COUPLING_RULE,
    relation_rule: RELATION_RULE,
    y_rule: Y_RULE,
    barrier_rule: BARRIER_RULE,
    loop_rule: LOOP_RULE,
    loop_cost_rule: LOOP_COST_RULE,
    modulation_rule: MODULATION_RULE,
    memory_rule: MEMORY_RULE,
    cost_rule: COST_RULE,
    accounting_scope: ACCOUNTING_SCOPE,
    system_model_rule: SYSTEM_MODEL_RULE,
    leverage_formula: LEVERAGE_FORMULA,
    success_condition: SUCCESS_CONDITION,
    declared: BARRIER_DECLARED,
    adaptive_v4_input_rule: INPUT_RULE_V3,
    adaptive_v4_adjust_rule: ADJUST_RULE_V3,
    stream_order: [...STREAM_ORDER],
    stream_passes: STREAM_PASSES,
    clean_copies: CLEAN_COPIES,
    coupled_copies: COUPLED_COPIES,
  };
}

function preregBody(tasks: readonly BarrierStreamTask[]) {
  return {
    fresh_seeds: [...FRESH_SEEDS],
    reserved_seed_rule: "A fresh seed is rejected when reservedSeeds() already contains it. That set is the sorted union of the prior seed list, the Adaptive v2, Adaptive v3, and Adaptive v4 fresh seeds, the superlinear excluded seeds, the superlinear fresh seeds, and one extra excluded seed that is not in those lists. Those integers are not copied into this document.",
    stream_passes: STREAM_PASSES,
    stream_order: [...STREAM_ORDER],
    clean_copies: CLEAN_COPIES,
    coupled_copies: COUPLED_COPIES,
    prototypes: PROTOTYPES,
    calibration_labels: [...CALIBRATION_LABELS],
    clean_epsilons: [...CLEAN_EPSILONS],
    coupled_patterns: COUPLED_PATTERNS,
    hierarchical_patterns: HIERARCHICAL_PATTERNS,
    wiring_rule: WIRING_RULE,
    policy: preregistrationPolicy(),
    tasks: tasks.map((task) => ({
      taskId: task.taskId,
      pass: task.pass,
      seed: task.seed,
      regime: task.regime,
      expectedBeneficialDepth: task.expectedBeneficialDepth,
      groups: task.groups,
      reference: task.reference,
      observable: observeGroups(task.groups, 1),
    })),
  };
}

function postHocAlignment(tasks: readonly BarrierStreamTask[], finals: readonly AdaptiveDepth[]): number {
  return tasks.filter((task, index) => task.expectedBeneficialDepth === finals[index]).length;
}

export function buildBarrierNodeV1Fixture(): {
  text: string;
  hash: string;
  fileSha256: string;
  preregText: string;
  preregHash: string;
  preregFileSha256: string;
} {
  const tasks = buildBarrierStream();
  const preregSource = preregBody(tasks);
  const prereg = seal(preregSource, "preregistrationHash");
  if (sha256Text(stableJson(preregSource)) !== prereg.hash) throw new Error("preregistration hash drifted");
  const demonstration = demonstrateBarrierNode();
  if (Object.values(demonstration).some((value) => value !== true)) throw new Error("barrier contract demonstration failed");
  const identity = readOnlySystemIdentity();
  const runnable = tasks.map(runnableOf);
  const armC = runArm(runnable, "C");
  const armE = runArm(runnable, "E");
  if (armC.barrierLoop !== 0) throw new Error("Arm C counted a BarrierNode loop");
  if (armC.rows.some((row) => row.barrierLoopOps !== 0 || row.modulated || row.candidateX !== null)) {
    throw new Error("Arm C ran BarrierNode");
  }
  if (!armE.canonical) throw new Error("Arm E did not run the barrier");
  if (armE.rows.some((row) => row.barrierLoopOps !== BARRIER_DECLARED.expectedBarrierLoopOpsPerTask || row.candidateX !== 0 || row.barrierIterations !== BARRIER_DECLARED.expectedContractions || row.barrierConverged !== true)) {
    throw new Error("an Arm E task left the pre-registered barrier orbit");
  }
  const trace = armE.canonical;
  if (trace.loopOps !== BARRIER_DECLARED.expectedLoopOps || trace.iterations !== BARRIER_DECLARED.expectedContractions || trace.x !== BARRIER_DECLARED.expectedTerminalX || trace.terminalU !== 0) {
    throw new Error("barrier loop did not match the pre-registered orbit");
  }
  const columns = {
    C: columnOf(armC, false),
    E: columnOf(armE, true),
  };
  for (const column of [columns.C, columns.E]) {
    if (column.probes_rejected !== column.tasks) throw new Error(`${column.id} accepted an unverified probe`);
    const parts = column.base_operations + column.verification_operations + column.coordination_operations + column.memory_store_operations + column.memory_retrieve_operations + column.memory_verify_operations + column.barrier_loop_operations;
    if (parts !== column.sequential_total_operations) throw new Error(`${column.id} left a cost out of the sequential total`);
  }
  const costsCounted = columns.E.barrier_loop_operations === tasks.length * BARRIER_DECLARED.expectedBarrierLoopOpsPerTask
    && columns.C.barrier_loop_operations === 0;
  const decision = leverageVerdict({
    tasks: tasks.length,
    verifiedC: columns.C.verified_useful_outcomes,
    sequentialC: columns.C.sequential_total_operations,
    verifiedE: columns.E.verified_useful_outcomes,
    sequentialE: columns.E.sequential_total_operations,
    probesC: columns.C.probes_rejected,
    probesE: columns.E.probes_rejected,
    costsCounted,
  });
  const reason = decision.verdict === "MET"
    ? `Arm E verified ${columns.E.verified_useful_outcomes} of ${tasks.length} outcomes and rejected ${columns.E.probes_rejected} of ${tasks.length} unverified probes. Leverage versus Arm C is ${decision.leverageRatio}. Sequential operations per verified outcome are ${columns.E.sequential_operations_per_verified_useful_outcome} for Arm E and ${columns.C.sequential_operations_per_verified_useful_outcome} for Arm C. Barrier loop operations on Arm E are ${columns.E.barrier_loop_operations}. Reused experience on ${armE.rows.filter((row) => row.reused).length} of ${tasks.length} tasks, of which ${armE.rows.filter((row) => row.modulated).length} were modulated by the converged barrier.`
    : decision.verdict === "INSUFFICIENT_EVIDENCE"
      ? "The leverage ratio is not defined from the measured counts."
      : `The pre-registered bar was not met. Leverage versus Arm C is ${decision.leverageRatio}. Arm E verified ${columns.E.verified_useful_outcomes} of ${tasks.length}. Arm C verified ${columns.C.verified_useful_outcomes} of ${tasks.length}. Probes rejected: C ${columns.C.probes_rejected}, E ${columns.E.probes_rejected}, each out of ${tasks.length}. Barrier loop operations on Arm E are ${columns.E.barrier_loop_operations}.`;
  const body = {
    status: STATUS_LABEL,
    power: "needs real board",
    physical_allocator: false,
    automatic_charging: false,
    contains_phi: false,
    clinical_claims: false,
    level_4_writes: false,
    silicon_speedup_claimed: false,
    units_are_not_directly_comparable: true,
    critical_path_label: BARRIER_CRITICAL_PATH_LABEL,
    acquisition_gate: { status_line: "LOCKED", met_count: 0, condition_count: 5 },
    preregistrationHash: prereg.hash,
    preregistration_file_sha256: sha256Text(prereg.text),
    leverage_formula: LEVERAGE_FORMULA,
    leverageRatio: decision.leverageRatio,
    verdict: decision.verdict,
    success_condition: SUCCESS_CONDITION,
    success: {
      verdict: decision.verdict,
      met: decision.verdict === "MET",
      leverageRatio: decision.leverageRatio,
      verifiedOutcomes_C: columns.C.verified_useful_outcomes,
      verifiedOutcomes_E: columns.E.verified_useful_outcomes,
      sequentialTotalOps_C: columns.C.sequential_total_operations,
      sequentialTotalOps_E: columns.E.sequential_total_operations,
      barrierLoopOps_E: columns.E.barrier_loop_operations,
      costs_counted: costsCounted,
      reason,
    },
    equation: {
      coupling_rule: COUPLING_RULE,
      relation_rule: RELATION_RULE,
      y_rule: Y_RULE,
      barrier_rule: BARRIER_RULE,
      loop_rule: LOOP_RULE,
      loop_cost_rule: LOOP_COST_RULE,
      modulation_rule: MODULATION_RULE,
      cost_rule: COST_RULE,
    },
    suite: {
      seeds: [...FRESH_SEEDS],
      passes: STREAM_PASSES,
      tasks: tasks.length,
      by_regime: {
        "level1-beneficial": tasks.filter((task) => task.regime === "level1-beneficial").length,
        "level2-beneficial": tasks.filter((task) => task.regime === "level2-beneficial").length,
        "level3-beneficial": tasks.filter((task) => task.regime === "level3-beneficial").length,
      },
    },
    arms: columns,
    barrier: {
      declared: BARRIER_DECLARED,
      orbit: trace.orbit,
      iterations: trace.iterations,
      candidate_x: trace.x,
      terminal_u: trace.terminalU,
      converged: trace.converged,
      loop_ops_per_task: trace.loopOps,
      admit_ops_per_task: BARRIER_DECLARED.expectedAdmitOps,
      barrier_loop_operations_per_task: BARRIER_DECLARED.expectedBarrierLoopOpsPerTask,
      barrier_loop_operations: columns.E.barrier_loop_operations,
      modulated_count: armE.rows.filter((row) => row.modulated).length,
      fallback_count: armE.rows.filter((row) => row.fallback).length,
      reused_experience_count: armE.rows.filter((row) => row.reused).length,
      stored_experience_count: armE.memorySize,
    },
    memory: {
      C: {
        memory_store_operations: columns.C.memory_store_operations,
        memory_retrieve_operations: columns.C.memory_retrieve_operations,
        memory_verify_operations: columns.C.memory_verify_operations,
        reused_experience_count: armC.rows.filter((row) => row.reused).length,
        stored_experience_count: armC.memorySize,
        fallback_count: armC.rows.filter((row) => row.fallback).length,
      },
      E: {
        memory_store_operations: columns.E.memory_store_operations,
        memory_retrieve_operations: columns.E.memory_retrieve_operations,
        memory_verify_operations: columns.E.memory_verify_operations,
        reused_experience_count: armE.rows.filter((row) => row.reused).length,
        stored_experience_count: armE.memorySize,
        fallback_count: armE.rows.filter((row) => row.fallback).length,
        modulated_count: armE.rows.filter((row) => row.modulated).length,
      },
    },
    compounding: {
      early_half: { C: columns.C.early_half, E: columns.E.early_half },
      late_half: { C: columns.C.late_half, E: columns.E.late_half },
    },
    alignment: {
      post_hoc: true,
      arm_C: postHocAlignment(tasks, armC.finals),
      arm_E: postHocAlignment(tasks, armE.finals),
      tasks: tasks.length,
    },
    system_model: identity,
    barrier_contract_demonstration: demonstration,
    arm_c_rows: armC.rows.map((row, index) => ({ ...row, pass: tasks[index]!.pass })),
    arm_e_rows: armE.rows.map((row, index) => ({ ...row, pass: tasks[index]!.pass })),
    replay: {
      command: BARRIER_REPLAY_COMMAND,
      alias: "npm run tetrahedral:barrier-node-benchmark",
      check: BARRIER_CHECK_COMMAND,
      fixture: BARRIER_FIXTURE_PATH,
      preregistration: BARRIER_PREREG_PATH,
    },
    software_host_timing: { stored: false },
    hash_note: "fixture_sha256 is the SHA-256 of the canonical JSON body with that field removed. The file SHA-256 is the SHA-256 of the sealed file.",
  };
  const sealed = seal(body, "fixture_sha256");
  return {
    text: sealed.text,
    hash: sealed.hash,
    fileSha256: sha256Text(sealed.text),
    preregText: prereg.text,
    preregHash: prereg.hash,
    preregFileSha256: sha256Text(prereg.text),
  };
}
