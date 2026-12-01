/**
 * Adaptive v4 benchmark. The preregistration hash is sealed before any arm runs.
 * Arm D adds causal verified memory on top of Adaptive v3. Adaptive v3 is not modified.
 * Software operation counts stay separate from hardware-simulation microseconds.
 * Read-only with respect to the Level 4 plant and the frozen fixtures.
 */
import type { AdaptiveAction, AdaptiveDepth, ProblemDescription } from "./adaptive";
import {
  ADJUST_RULE_V3,
  INPUT_RULE_V3,
  adjustDepthV3,
  observeGroups,
  selectInitialDepthV3,
} from "./adaptive-v3";
import type { ViewPoint } from "./adaptive-v3";
import { sha256Text, seal, stableJson } from "../hash";
import { STATUS_LABEL } from "./benchmark";
import { OpCounter } from "./geometry";
import type { StrategyId } from "./cell";
import { CALIBRATION_LABELS, DepthEvaluator, PROTOTYPES, WIRING_RULE } from "./regime-runner";
import { CLEAN_EPSILONS, COUPLED_PATTERNS, HIERARCHICAL_PATTERNS } from "./regime-suite";
import {
  CLEAN_COPIES,
  COUPLED_COPIES,
  FRESH_SEEDS,
  STREAM_ORDER,
  STREAM_PASSES,
  buildStream,
  type StreamTask,
} from "./adaptive-v4-suite";
import {
  MEMORY_CONTRACT,
  VerifiedMemory,
  demonstrateMemoryContract,
  liveWeights,
  matchResidual,
  matchWeights,
  runLocalDepth,
  screenHit,
  signatureParts,
} from "./verified-memory";

export const ADAPTIVE_V4_FIXTURE_PATH = "fixtures/capability/tetrahedral-adaptive-v4.json";
export const ADAPTIVE_V4_PREREG_PATH = "fixtures/capability/tetrahedral-adaptive-v4-prereg.json";
export const ADAPTIVE_V4_REPLAY_COMMAND = "npm run tetrahedral:adaptive-v4-benchmark";
export const ADAPTIVE_V4_CHECK_COMMAND = "npm run check:tetrahedral-adaptive-v4";
export const ADAPTIVE_V4_CRITICAL_PATH_LABEL =
  "modeled parallel critical path across the active cells in software simulation, not hardware wall time. Memory store, retrieve, and verify operations are serial and are included on this path.";

export const LEVERAGE_FORMULA =
  "Leverage = (verifiedOutcomes_D / sequentialTotalOps_D) / (verifiedOutcomes_C / sequentialTotalOps_C)";

export const SUCCESS_CONDITION_V4 =
  "Leverage > 1.0. No correctness regression: verifiedOutcomes_D is at least verifiedOutcomes_C, and Arm D verifies every task. Every unverified probe is rejected on Arms A, B, C, and D. The ratio uses counted software operations, including memory store, retrieve, and verify. Hardware-simulation microseconds are not in the ratio. The beneficial depth stored beside each task is for post-hoc alignment only.";

export type LeverageVerdict = "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";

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
  readonly base: number;
  readonly verification: number;
  readonly coordination: number;
  readonly critical: number;
  readonly verifiedSuccess: boolean;
  readonly probeRejected: boolean;
  readonly votes: readonly StrategyId[];
  readonly predicted: StrategyId;
  readonly finalL: AdaptiveDepth;
  readonly initialL: AdaptiveDepth;
  readonly action: AdaptiveAction;
};

export type MemoryRow = {
  readonly taskId: string;
  readonly seed: number;
  readonly pass: number;
  readonly signature: string;
  readonly reused: boolean;
  readonly stored: boolean;
  readonly fallback: boolean;
  readonly verified: boolean;
  readonly probeRejected: boolean;
  readonly base: number;
  readonly verification: number;
  readonly coordination: number;
  readonly memoryStore: number;
  readonly memoryRetrieve: number;
  readonly memoryVerify: number;
  readonly sequential: number;
};

type HalfStats = {
  readonly tasks: number;
  readonly verified_useful_outcomes: number;
  readonly probes_rejected: number;
  readonly sequential_operations: number;
  readonly sequential_operations_per_verified_useful_outcome: number | null;
  readonly reused_experience: number;
};

type ArmColumn = {
  readonly id: "A" | "B" | "C" | "D";
  readonly name: string;
  readonly memory: boolean;
  readonly base_operations: number;
  readonly verification_operations: number;
  readonly coordination_operations: number;
  readonly memory_store_operations: number;
  readonly memory_retrieve_operations: number;
  readonly memory_verify_operations: number;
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
  readonly verifiedD: number;
  readonly sequentialD: number;
  readonly probesRejected: readonly number[];
}): { readonly leverageRatio: number | null; readonly verdict: LeverageVerdict } {
  if (input.tasks <= 0 || input.verifiedC === 0 || input.verifiedD === 0 || input.sequentialC === 0 || input.sequentialD === 0) {
    return { leverageRatio: null, verdict: "INSUFFICIENT_EVIDENCE" };
  }
  const leverageRatio = (input.verifiedD / input.sequentialD) / (input.verifiedC / input.sequentialC);
  const probesOk = input.probesRejected.length === 4 && input.probesRejected.every((count) => count === input.tasks);
  const met = leverageRatio > 1 && input.verifiedD >= input.verifiedC && input.verifiedD === input.tasks && probesOk;
  return { leverageRatio, verdict: met ? "MET" : "NOT MET" };
}

function runnableOf(task: StreamTask): Runnable {
  return { taskId: task.taskId, seed: task.seed, groups: task.groups, reference: task.reference };
}

function runAdaptiveTask(
  task: Runnable,
  machines: Machines,
  observed?: { readonly problem: ProblemDescription; readonly base: number },
): TaskRun {
  const ops = new OpCounter();
  const problem = observed ? observed.problem : observeGroups(task.groups, 1, ops);
  const observeBase = observed ? observed.base : ops.base;
  const initialL = selectInitialDepthV3(problem);
  const intermediate = machines[initialL].run(task.groups, task.seed, task.reference);
  const decision = adjustDepthV3(initialL, problem, {
    verified: intermediate.verified,
    probeRejected: intermediate.probeRejected,
    disagreement: intermediate.disagreement,
    gateErrors: intermediate.gateErrors,
  });
  if (decision.initialL !== initialL) throw new Error("initial depth changed inside the adjustment");
  const final = decision.finalL === initialL ? intermediate : machines[decision.finalL].run(task.groups, task.seed, task.reference);
  const rerun = final === intermediate ? 0 : 1;
  return {
    base: observeBase + intermediate.baseOperations + rerun * final.baseOperations,
    verification: intermediate.verificationOperations + rerun * final.verificationOperations,
    coordination: intermediate.coordinationOperations + rerun * final.coordinationOperations,
    critical: intermediate.criticalPathOperations + rerun * final.criticalPathOperations,
    verifiedSuccess: final.verifiedSuccess,
    probeRejected: intermediate.probeRejected && final.probeRejected,
    votes: final.votes,
    predicted: final.predicted,
    finalL: decision.finalL,
    initialL,
    action: decision.action,
  };
}

function runFixed(tasks: readonly Runnable[], depth: 1 | 2) {
  const machine = new DepthEvaluator(depth, `arm-${depth === 1 ? "a" : "b"}-l${depth}`);
  const rows: { sequential: number; verified: boolean; probeRejected: boolean }[] = [];
  let base = machine.setupBase;
  let verification = machine.setupVerification;
  let coordination = machine.setupCoordination;
  let critical = machine.setupCritical;
  for (const task of tasks) {
    const result = machine.run(task.groups, task.seed, task.reference);
    base += result.baseOperations;
    verification += result.verificationOperations;
    coordination += result.coordinationOperations;
    critical += result.criticalPathOperations;
    rows.push({
      sequential: result.sequentialOperations,
      verified: result.verifiedSuccess,
      probeRejected: result.probeRejected,
    });
  }
  return {
    id: depth === 1 ? "A" as const : "B" as const,
    name: depth === 1 ? "Fixed Level 1" : "Fixed Level 2",
    setupSequential: machine.setupBase + machine.setupVerification + machine.setupCoordination,
    setupCritical: machine.setupCritical,
    base,
    verification,
    coordination,
    critical,
    memoryStore: 0,
    memoryRetrieve: 0,
    memoryVerify: 0,
    rows,
  };
}

function runAdaptiveArm(tasks: readonly Runnable[]) {
  const machines: Machines = {
    1: new DepthEvaluator(1, "arm-c-l1"),
    2: new DepthEvaluator(2, "arm-c-l2"),
    3: new DepthEvaluator(3, "arm-c-l3"),
  };
  const setupBase = machines[1].setupBase + machines[2].setupBase + machines[3].setupBase;
  const setupVerification = machines[1].setupVerification + machines[2].setupVerification + machines[3].setupVerification;
  const setupCoordination = machines[1].setupCoordination + machines[2].setupCoordination + machines[3].setupCoordination;
  const setupCritical = Math.max(machines[1].setupCritical, machines[2].setupCritical, machines[3].setupCritical);
  let base = setupBase;
  let verification = setupVerification;
  let coordination = setupCoordination;
  let critical = setupCritical;
  const rows: { sequential: number; verified: boolean; probeRejected: boolean }[] = [];
  const finals: AdaptiveDepth[] = [];
  for (const task of tasks) {
    const result = runAdaptiveTask(task, machines);
    base += result.base;
    verification += result.verification;
    coordination += result.coordination;
    critical += result.critical;
    rows.push({
      sequential: result.base + result.verification + result.coordination,
      verified: result.verifiedSuccess,
      probeRejected: result.probeRejected,
    });
    finals.push(result.finalL);
  }
  return {
    id: "C" as const,
    name: "Adaptive v3",
    setupSequential: setupBase + setupVerification + setupCoordination,
    setupCritical,
    base,
    verification,
    coordination,
    critical,
    memoryStore: 0,
    memoryRetrieve: 0,
    memoryVerify: 0,
    rows,
    finals,
  };
}

function runVerifiedMemory(tasks: readonly Runnable[]) {
  const machines: Machines = {
    1: new DepthEvaluator(1, "arm-d-l1"),
    2: new DepthEvaluator(2, "arm-d-l2"),
    3: new DepthEvaluator(3, "arm-d-l3"),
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
  const rows: MemoryRow[] = [];
  const finals: AdaptiveDepth[] = [];
  tasks.forEach((task) => {
    const observed = new OpCounter();
    const problem = observeGroups(task.groups, 1, observed);
    const initialL = selectInitialDepthV3(problem);
    const parts = signatureParts(task.groups, problem);
    const retrieval = memory.retrieve(parts);
    let taskBase = observed.base;
    let taskVerification = 0;
    let taskCoordination = 0;
    let taskCritical = 0;
    let taskStore = 0;
    let taskVerify = 0;
    let reused = false;
    let fallback = false;
    let run: TaskRun;
    if (retrieval.record) {
      const screen = screenHit(retrieval.record, parts, initialL);
      taskVerify += screen.operations;
      if (screen.proceed) {
        const weights = matchWeights(retrieval.record, liveWeights(machines[retrieval.record.depth]));
        taskVerify += weights.operations;
        if (!weights.match) {
          fallback = true;
          run = runAdaptiveTask(task, machines, { problem, base: 0 });
          taskBase += run.base;
          taskVerification += run.verification;
          taskCoordination += run.coordination;
          taskCritical += run.critical;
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
            base: taskBase,
            verification: taskVerification,
            coordination: 0,
            critical: taskCritical,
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
        run = runAdaptiveTask(task, machines, { problem, base: 0 });
        taskBase += run.base;
        taskVerification += run.verification;
        taskCoordination += run.coordination;
        taskCritical += run.critical;
      }
    } else {
      run = runAdaptiveTask(task, machines, { problem, base: 0 });
      taskBase += run.base;
      taskVerification += run.verification;
      taskCoordination += run.coordination;
      taskCritical += run.critical;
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
    const taskSequential = taskBase + taskVerification + taskCoordination + taskStore + retrieval.operations + taskVerify;
    base += taskBase;
    verification += taskVerification;
    coordination += taskCoordination;
    memoryStore += taskStore;
    memoryRetrieve += retrieval.operations;
    memoryVerify += taskVerify;
    critical += taskCritical + taskStore + retrieval.operations + taskVerify;
    rows.push({
      taskId: task.taskId,
      seed: task.seed,
      pass: 0,
      signature: parts.join(","),
      reused,
      stored,
      fallback,
      verified: run.verifiedSuccess,
      probeRejected: run.probeRejected,
      base: taskBase,
      verification: taskVerification,
      coordination: taskCoordination,
      memoryStore: taskStore,
      memoryRetrieve: retrieval.operations,
      memoryVerify: taskVerify,
      sequential: taskSequential,
    });
    finals.push(run.finalL);
  });
  return {
    id: "D" as const,
    name: "Adaptive v3 + verified memory",
    setupSequential: setupBase + setupVerification + setupCoordination,
    setupCritical,
    base,
    verification,
    coordination,
    critical,
    memoryStore,
    memoryRetrieve,
    memoryVerify,
    rows,
    finals,
    memorySize: memory.size,
  };
}

function halfStats(
  rows: readonly { sequential: number; verified: boolean; probeRejected: boolean; reused?: boolean }[],
  start: number,
  end: number,
  setupSequential: number,
): HalfStats {
  let sequential = start === 0 ? setupSequential : 0;
  let verified = 0;
  let probes = 0;
  let reused = 0;
  for (let index = start; index < end; index += 1) {
    const row = rows[index];
    if (!row) throw new Error("missing half row");
    sequential += row.sequential;
    if (row.verified) verified += 1;
    if (row.probeRejected) probes += 1;
    if (row.reused) reused += 1;
  }
  return {
    tasks: end - start,
    verified_useful_outcomes: verified,
    probes_rejected: probes,
    sequential_operations: sequential,
    sequential_operations_per_verified_useful_outcome: perOutcome(sequential, verified),
    reused_experience: reused,
  };
}

function columnOf(arm: {
  id: "A" | "B" | "C" | "D";
  name: string;
  setupSequential: number;
  base: number;
  verification: number;
  coordination: number;
  critical: number;
  memoryStore: number;
  memoryRetrieve: number;
  memoryVerify: number;
  rows: readonly { sequential: number; verified: boolean; probeRejected: boolean; reused?: boolean }[];
}, memory: boolean): ArmColumn {
  const sequential = arm.base + arm.verification + arm.coordination + arm.memoryStore + arm.memoryRetrieve + arm.memoryVerify;
  const verified = arm.rows.filter((row) => row.verified).length;
  const probes = arm.rows.filter((row) => row.probeRejected).length;
  const half = Math.floor(arm.rows.length / 2);
  const taskSequential = arm.rows.reduce((sum, row) => sum + row.sequential, 0);
  if (taskSequential + arm.setupSequential !== sequential) throw new Error(`${arm.id} sequential total does not match its tasks plus setup`);
  return {
    id: arm.id,
    name: arm.name,
    memory,
    base_operations: arm.base,
    verification_operations: arm.verification,
    coordination_operations: arm.coordination,
    memory_store_operations: arm.memoryStore,
    memory_retrieve_operations: arm.memoryRetrieve,
    memory_verify_operations: arm.memoryVerify,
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

export function preregistrationPolicy(): {
  readonly arms: readonly { readonly id: string; readonly name: string; readonly memory: boolean }[];
  readonly memory_contract: string;
  readonly leverage_formula: string;
  readonly success_condition: string;
  readonly adaptive_v3_input_rule: string;
  readonly adaptive_v3_adjust_rule: string;
  readonly stream_order: readonly string[];
  readonly stream_passes: number;
  readonly clean_copies: number;
  readonly coupled_copies: number;
} {
  return {
    arms: [
      { id: "A", name: "Fixed Level 1", memory: false },
      { id: "B", name: "Fixed Level 2", memory: false },
      { id: "C", name: "Adaptive v3", memory: false },
      { id: "D", name: "Adaptive v3 + verified memory", memory: true },
    ],
    memory_contract: MEMORY_CONTRACT,
    leverage_formula: LEVERAGE_FORMULA,
    success_condition: SUCCESS_CONDITION_V4,
    adaptive_v3_input_rule: INPUT_RULE_V3,
    adaptive_v3_adjust_rule: ADJUST_RULE_V3,
    stream_order: [...STREAM_ORDER],
    stream_passes: STREAM_PASSES,
    clean_copies: CLEAN_COPIES,
    coupled_copies: COUPLED_COPIES,
  };
}

function preregBody(tasks: readonly StreamTask[]) {
  return {
    fresh_seeds: [...FRESH_SEEDS],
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

function postHocAlignment(tasks: readonly StreamTask[], finals: readonly AdaptiveDepth[]): number {
  return tasks.filter((task, index) => task.expectedBeneficialDepth === finals[index]).length;
}

export function buildTetrahedralAdaptiveV4Fixture(): {
  text: string;
  hash: string;
  fileSha256: string;
  preregText: string;
  preregHash: string;
  preregFileSha256: string;
} {
  const tasks = buildStream();
  const preregSource = preregBody(tasks);
  const prereg = seal(preregSource, "preregistrationHash");
  if (sha256Text(stableJson(preregSource)) !== prereg.hash) throw new Error("preregistration hash drifted");
  const runnable = tasks.map(runnableOf);
  const demonstration = demonstrateMemoryContract();
  if (Object.values(demonstration).some((value) => value !== true)) throw new Error("verified memory contract demonstration failed");
  const armA = runFixed(runnable, 1);
  const armB = runFixed(runnable, 2);
  const armC = runAdaptiveArm(runnable);
  const armD = runVerifiedMemory(runnable);
  const columns = {
    A: columnOf(armA, false),
    B: columnOf(armB, false),
    C: columnOf(armC, false),
    D: columnOf({ ...armD, rows: armD.rows }, true),
  };
  for (const column of [columns.A, columns.B, columns.C, columns.D]) {
    if (column.probes_rejected !== column.tasks) throw new Error(`${column.id} accepted an unverified probe`);
  }
  const decision = leverageVerdict({
    tasks: tasks.length,
    verifiedC: columns.C.verified_useful_outcomes,
    sequentialC: columns.C.sequential_total_operations,
    verifiedD: columns.D.verified_useful_outcomes,
    sequentialD: columns.D.sequential_total_operations,
    probesRejected: [columns.A.probes_rejected, columns.B.probes_rejected, columns.C.probes_rejected, columns.D.probes_rejected],
  });
  const half = Math.floor(tasks.length / 2);
  const earlyReused = armD.rows.slice(0, half).filter((row) => row.reused).length;
  const lateReused = armD.rows.slice(half).filter((row) => row.reused).length;
  const reason = decision.verdict === "MET"
    ? `Arm D verified ${columns.D.verified_useful_outcomes} of ${tasks.length} outcomes and rejected ${columns.D.probes_rejected} of ${tasks.length} unverified probes. Leverage versus Arm C is ${decision.leverageRatio}. Sequential operations per verified outcome are ${columns.D.sequential_operations_per_verified_useful_outcome} for Arm D and ${columns.C.sequential_operations_per_verified_useful_outcome} for Arm C. Reused experience on ${armD.rows.filter((row) => row.reused).length} of ${tasks.length} tasks.`
    : decision.verdict === "INSUFFICIENT_EVIDENCE"
      ? "The leverage ratio is not defined from the measured counts."
      : `The pre-registered bar was not met. Leverage versus Arm C is ${decision.leverageRatio}. Arm D verified ${columns.D.verified_useful_outcomes} of ${tasks.length}. Arm C verified ${columns.C.verified_useful_outcomes} of ${tasks.length}. Probes rejected: A ${columns.A.probes_rejected}, B ${columns.B.probes_rejected}, C ${columns.C.probes_rejected}, D ${columns.D.probes_rejected}, each out of ${tasks.length}.`;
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
    critical_path_label: ADAPTIVE_V4_CRITICAL_PATH_LABEL,
    acquisition_gate: { status_line: "LOCKED", met_count: 0, condition_count: 5 },
    preregistrationHash: prereg.hash,
    preregistration_file_sha256: sha256Text(prereg.text),
    leverage_formula: LEVERAGE_FORMULA,
    leverageRatio: decision.leverageRatio,
    verdict: decision.verdict,
    success_condition: SUCCESS_CONDITION_V4,
    success: {
      verdict: decision.verdict,
      met: decision.verdict === "MET",
      leverageRatio: decision.leverageRatio,
      verifiedOutcomes_C: columns.C.verified_useful_outcomes,
      verifiedOutcomes_D: columns.D.verified_useful_outcomes,
      sequentialTotalOps_C: columns.C.sequential_total_operations,
      sequentialTotalOps_D: columns.D.sequential_total_operations,
      reason,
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
    memory: {
      memory_store_operations: columns.D.memory_store_operations,
      memory_retrieve_operations: columns.D.memory_retrieve_operations,
      memory_verify_operations: columns.D.memory_verify_operations,
      reused_experience_count: armD.rows.filter((row) => row.reused).length,
      reused_experience_rate: armD.rows.filter((row) => row.reused).length / tasks.length,
      stored_experience_count: armD.memorySize,
      fallback_count: armD.rows.filter((row) => row.fallback).length,
      early_half_reused: earlyReused,
      late_half_reused: lateReused,
    },
    compounding: {
      early_half: { C: columns.C.early_half, D: columns.D.early_half },
      late_half: { C: columns.C.late_half, D: columns.D.late_half },
    },
    alignment: {
      arm_C: postHocAlignment(tasks, armC.finals),
      arm_D: postHocAlignment(tasks, armD.finals),
      tasks: tasks.length,
    },
    memory_contract_demonstration: demonstration,
    arm_d_rows: armD.rows.map((row, index) => ({ ...row, pass: tasks[index]!.pass })),
    replay: {
      command: ADAPTIVE_V4_REPLAY_COMMAND,
      check: ADAPTIVE_V4_CHECK_COMMAND,
      fixture: ADAPTIVE_V4_FIXTURE_PATH,
      preregistration: ADAPTIVE_V4_PREREG_PATH,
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
