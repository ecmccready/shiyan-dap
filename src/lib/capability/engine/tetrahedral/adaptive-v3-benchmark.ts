/**
 * Adaptive v3 benchmark. The preregistration hash is sealed before any
 * fixed-depth or adaptive evaluator runs. Software operation counts stay
 * separate from hardware-simulation microseconds.
 * Read-only with respect to the Level 4 plant and the frozen fixtures.
 */
import { sha256Text, seal, stableJson } from "../hash";
import { STATUS_LABEL } from "./benchmark";
import {
  ADJUST_RULE_V3,
  INPUT_RULE_V3,
  SUCCESS_CONDITION_V3,
  adjustDepthV3,
  demonstrateRuleV3,
  observeGroups,
  preregistrationPolicy,
  selectInitialDepthV3,
} from "./adaptive-v3";
import type { AdaptiveAction, AdaptiveDepth } from "./adaptive";
import { OpCounter } from "./geometry";
import { CALIBRATION_LABELS, DepthEvaluator, PROTOTYPES, WIRING_RULE } from "./regime-runner";
import { CLEAN_EPSILONS, COUPLED_PATTERNS, FRESH_SEEDS, HIERARCHICAL_PATTERNS, buildSuite, type RegimeName, type SuiteTask } from "./regime-suite";

export const ADAPTIVE_V3_FIXTURE_PATH = "fixtures/capability/tetrahedral-adaptive-v3.json";
export const ADAPTIVE_V3_PREREG_PATH = "fixtures/capability/tetrahedral-adaptive-v3-prereg.json";
export const ADAPTIVE_V3_REPLAY_COMMAND = "npm run tetrahedral:adaptive-v3-benchmark";
export const ADAPTIVE_V3_CHECK_COMMAND = "npm run check:tetrahedral-adaptive-v3";
export const ADAPTIVE_V3_CRITICAL_PATH_LABEL =
  "modeled parallel critical path across the active cells in software simulation, not hardware wall time";

type RegimeCounts = Record<RegimeName, { readonly tasks: number; readonly verified_useful_outcomes: number }>;

type Column = {
  readonly name: string;
  readonly depth: AdaptiveDepth | "adaptive";
  readonly cells: number;
  readonly base_operations: number;
  readonly verification_operations: number;
  readonly coordination_operations: number;
  readonly coordination_overhead_percent: number;
  readonly sequential_total_operations: number;
  readonly modeled_parallel_critical_path_operations: number;
  readonly verified_useful_outcomes: number;
  readonly tasks: number;
  readonly probes_rejected: number;
  readonly verified_useful_outcomes_per_1000_sequential_operations: number | null;
  readonly sequential_operations_per_verified_useful_outcome: number | null;
  readonly critical_path_operations_per_verified_useful_outcome: number | null;
  readonly by_regime: RegimeCounts;
};

function round6(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function emptyRegimes(): Record<RegimeName, { tasks: number; verified_useful_outcomes: number }> {
  return {
    "level1-beneficial": { tasks: 0, verified_useful_outcomes: 0 },
    "level2-beneficial": { tasks: 0, verified_useful_outcomes: 0 },
    "level3-beneficial": { tasks: 0, verified_useful_outcomes: 0 },
  };
}

function columnOf(name: string, depth: Column["depth"], cells: number, parts: {
  base: number;
  verification: number;
  coordination: number;
  critical: number;
  verified: number;
  probes: number;
  tasks: number;
  byRegime: RegimeCounts;
}): Column {
  const sequential = parts.base + parts.verification + parts.coordination;
  return {
    name,
    depth,
    cells,
    base_operations: parts.base,
    verification_operations: parts.verification,
    coordination_operations: parts.coordination,
    coordination_overhead_percent: sequential === 0 ? 0 : round6((parts.coordination / sequential) * 100),
    sequential_total_operations: sequential,
    modeled_parallel_critical_path_operations: parts.critical,
    verified_useful_outcomes: parts.verified,
    tasks: parts.tasks,
    probes_rejected: parts.probes,
    verified_useful_outcomes_per_1000_sequential_operations: sequential === 0 ? null : round6((parts.verified / sequential) * 1000),
    sequential_operations_per_verified_useful_outcome: parts.verified === 0 ? null : round6(sequential / parts.verified),
    critical_path_operations_per_verified_useful_outcome: parts.verified === 0 ? null : round6(parts.critical / parts.verified),
    by_regime: parts.byRegime,
  };
}

function runFixed(tasks: readonly SuiteTask[], depth: 1 | 2 | 3) {
  const machine = new DepthEvaluator(depth, `fixed-l${depth}`);
  const byRegime = emptyRegimes();
  let base = machine.setupBase;
  let verification = machine.setupVerification;
  let coordination = machine.setupCoordination;
  let critical = machine.setupCritical;
  let verified = 0;
  let probes = 0;
  const outcomes: { taskId: string; verified_success: boolean; probe_rejected: boolean; sequential_operations: number }[] = [];
  for (const task of tasks) {
    const result = machine.run(task.groups, task.seed, task.reference);
    base += result.baseOperations;
    verification += result.verificationOperations;
    coordination += result.coordinationOperations;
    critical += result.criticalPathOperations;
    byRegime[task.regime].tasks += 1;
    if (result.verifiedSuccess) {
      verified += 1;
      byRegime[task.regime].verified_useful_outcomes += 1;
    }
    if (result.probeRejected) probes += 1;
    outcomes.push({
      taskId: task.taskId,
      verified_success: result.verifiedSuccess,
      probe_rejected: result.probeRejected,
      sequential_operations: result.sequentialOperations,
    });
  }
  return {
    column: columnOf(`Fixed Level ${depth}`, depth, depth === 1 ? 1 : depth === 2 ? 4 : 16, {
      base, verification, coordination, critical, verified, probes, tasks: tasks.length, byRegime,
    }),
    outcomes,
    weight_snapshots_skipped: machine.weightTrafficSkipped,
  };
}

function runAdaptive(tasks: readonly SuiteTask[]) {
  const machines = {
    1: new DepthEvaluator(1, "adaptive-l1"),
    2: new DepthEvaluator(2, "adaptive-l2"),
    3: new DepthEvaluator(3, "adaptive-l3"),
  } as const;
  const byRegime = emptyRegimes();
  let base = machines[1].setupBase + machines[2].setupBase + machines[3].setupBase;
  let verification = machines[1].setupVerification + machines[2].setupVerification + machines[3].setupVerification;
  let coordination = machines[1].setupCoordination + machines[2].setupCoordination + machines[3].setupCoordination;
  let critical = Math.max(machines[1].setupCritical, machines[2].setupCritical, machines[3].setupCritical);
  let verified = 0;
  let probes = 0;
  const traces = [];
  for (const task of tasks) {
    const ops = new OpCounter();
    const problem = observeGroups(task.groups, 1, ops);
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
    base += ops.base + intermediate.baseOperations + (final === intermediate ? 0 : final.baseOperations);
    verification += intermediate.verificationOperations + (final === intermediate ? 0 : final.verificationOperations);
    coordination += intermediate.coordinationOperations + (final === intermediate ? 0 : final.coordinationOperations);
    critical += intermediate.criticalPathOperations + (final === intermediate ? 0 : final.criticalPathOperations);
    byRegime[task.regime].tasks += 1;
    if (final.verifiedSuccess) {
      verified += 1;
      byRegime[task.regime].verified_useful_outcomes += 1;
    }
    if (intermediate.probeRejected && final.probeRejected) probes += 1;
    traces.push({
      taskId: task.taskId,
      seed: task.seed,
      regime: task.regime,
      inputs: decision.inputs,
      score: decision.score,
      initialL: decision.initialL,
      intermediate: {
        verified: intermediate.verified,
        probe_rejected: intermediate.probeRejected,
        disagreement: intermediate.disagreement,
        gate_errors: intermediate.gateErrors,
        predicted: intermediate.predicted,
      },
      action: decision.action,
      finalL: decision.finalL,
      reason: decision.reason,
      verifiedSuccess: final.verifiedSuccess,
      probeRejected: final.probeRejected && intermediate.probeRejected,
      sequentialOps: ops.base + intermediate.sequentialOperations + (final === intermediate ? 0 : final.sequentialOperations),
      coordinationOps: intermediate.coordinationOperations + (final === intermediate ? 0 : final.coordinationOperations),
      criticalPathOps: intermediate.criticalPathOperations + (final === intermediate ? 0 : final.criticalPathOperations),
      final_predicted: final.predicted,
    });
  }
  const column = columnOf("Adaptive v3", "adaptive", 16, {
    base,
    verification,
    coordination,
    critical,
    verified,
    probes,
    tasks: tasks.length,
    byRegime,
  });
  return { column, traces, weight_snapshots_skipped: machines[2].weightTrafficSkipped + machines[3].weightTrafficSkipped };
}

function countDepths(values: readonly AdaptiveDepth[]): Record<AdaptiveDepth, number> {
  return { 1: values.filter((depth) => depth === 1).length, 2: values.filter((depth) => depth === 2).length, 3: values.filter((depth) => depth === 3).length };
}

function countActions(values: readonly AdaptiveAction[]): Record<AdaptiveAction, number> {
  return { hold: values.filter((action) => action === "hold").length, expand: values.filter((action) => action === "expand").length, contract: values.filter((action) => action === "contract").length };
}

function preregBody(tasks: readonly SuiteTask[]) {
  return {
    fresh_seeds: [...FRESH_SEEDS],
    prototypes: PROTOTYPES,
    calibration_labels: [...CALIBRATION_LABELS],
    clean_epsilons: [...CLEAN_EPSILONS],
    coupled_patterns: COUPLED_PATTERNS,
    hierarchical_patterns: HIERARCHICAL_PATTERNS,
    wiring_rule: WIRING_RULE,
    policy: preregistrationPolicy(),
    tasks: tasks.map((task) => ({
      taskId: task.taskId,
      seed: task.seed,
      regime: task.regime,
      expectedBeneficialDepth: task.expectedBeneficialDepth,
      groups: task.groups,
      reference: task.reference,
      observable: observeGroups(task.groups, 1),
    })),
  };
}

function beats(adaptive: number | null, fixed: number | null, higherIsBetter: boolean): boolean {
  if (adaptive === null || fixed === null) return false;
  return higherIsBetter ? adaptive > fixed : adaptive < fixed;
}

export function buildTetrahedralAdaptiveV3Fixture(): {
  text: string;
  hash: string;
  preregText: string;
  preregHash: string;
} {
  const tasks = buildSuite();
  const prereg = seal(preregBody(tasks), "preregistrationHash");
  const level1 = runFixed(tasks, 1);
  const level2 = runFixed(tasks, 2);
  const level3 = runFixed(tasks, 3);
  const adaptive = runAdaptive(tasks);
  const fixed = [level1.column, level2.column, level3.column];
  const accuracy = adaptive.column.verified_useful_outcomes === tasks.length
    && fixed.every((column) => adaptive.column.verified_useful_outcomes >= column.verified_useful_outcomes)
    && adaptive.column.probes_rejected === tasks.length
    && fixed.every((column) => column.probes_rejected === tasks.length);
  const efficiency = fixed.every((column) =>
    beats(adaptive.column.verified_useful_outcomes_per_1000_sequential_operations, column.verified_useful_outcomes_per_1000_sequential_operations, true)
    && beats(adaptive.column.sequential_operations_per_verified_useful_outcome, column.sequential_operations_per_verified_useful_outcome, false));
  const met = accuracy && efficiency;
  const aligned = adaptive.traces.filter((trace, index) => trace.finalL === tasks[index]!.expectedBeneficialDepth).length;
  const reason = met
    ? `Adaptive v3 verified ${adaptive.column.verified_useful_outcomes} of ${tasks.length} outcomes and rejected ${adaptive.column.probes_rejected} of ${tasks.length} unverified probes. Sequential operations per verified outcome are ${adaptive.column.sequential_operations_per_verified_useful_outcome}, below Fixed Level 1 (${level1.column.sequential_operations_per_verified_useful_outcome}), Fixed Level 2 (${level2.column.sequential_operations_per_verified_useful_outcome}), and Fixed Level 3 (${level3.column.sequential_operations_per_verified_useful_outcome}).`
    : `The pre-registered bar was not met. Adaptive v3 verified ${adaptive.column.verified_useful_outcomes} of ${tasks.length}. Probes rejected ${adaptive.column.probes_rejected} of ${tasks.length}. Sequential operations per verified outcome: adaptive ${adaptive.column.sequential_operations_per_verified_useful_outcome}, Fixed Level 1 ${level1.column.sequential_operations_per_verified_useful_outcome}, Fixed Level 2 ${level2.column.sequential_operations_per_verified_useful_outcome}, Fixed Level 3 ${level3.column.sequential_operations_per_verified_useful_outcome}.`;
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
    critical_path_label: ADAPTIVE_V3_CRITICAL_PATH_LABEL,
    acquisition_gate: { status_line: "LOCKED", met_count: 0, condition_count: 5 },
    preregistrationHash: prereg.hash,
    input_rule: INPUT_RULE_V3,
    adjust_rule: ADJUST_RULE_V3,
    wiring_rule: WIRING_RULE,
    success_condition: SUCCESS_CONDITION_V3,
    success: {
      verdict: met ? "MET" : "NOT MET",
      met,
      accuracy,
      efficiency,
      fresh_verified_useful_outcomes: adaptive.column.verified_useful_outcomes,
      fresh_tasks: tasks.length,
      reason,
    },
    suite: {
      seeds: [...FRESH_SEEDS],
      tasks: tasks.length,
      by_regime: {
        "level1-beneficial": tasks.filter((task) => task.regime === "level1-beneficial").length,
        "level2-beneficial": tasks.filter((task) => task.regime === "level2-beneficial").length,
        "level3-beneficial": tasks.filter((task) => task.regime === "level3-beneficial").length,
      },
    },
    fixed_level_1: level1.column,
    fixed_level_2: level2.column,
    fixed_level_3: level3.column,
    adaptive_v3: adaptive.column,
    distribution: {
      initial_depth: countDepths(adaptive.traces.map((trace) => trace.initialL)),
      final_depth: countDepths(adaptive.traces.map((trace) => trace.finalL)),
      actions: countActions(adaptive.traces.map((trace) => trace.action)),
      aligned_with_beneficial_depth: aligned,
      tasks: tasks.length,
    },
    weight_snapshots_skipped: {
      fixed_level_2: level2.weight_snapshots_skipped,
      fixed_level_3: level3.weight_snapshots_skipped,
      adaptive: adaptive.weight_snapshots_skipped,
    },
    demonstrations: demonstrateRuleV3(),
    traces: adaptive.traces,
    fixed_outcomes: {
      fixed_level_1: level1.outcomes,
      fixed_level_2: level2.outcomes,
      fixed_level_3: level3.outcomes,
    },
    replay: { command: ADAPTIVE_V3_REPLAY_COMMAND, check: ADAPTIVE_V3_CHECK_COMMAND, fixture: ADAPTIVE_V3_FIXTURE_PATH, preregistration: ADAPTIVE_V3_PREREG_PATH },
    software_host_timing: { stored: false },
  };
  const sealed = seal(body, "fixture_sha256");
  if (sha256Text(stableJson(preregBody(tasks))) !== prereg.hash) throw new Error("preregistration hash drifted");
  return { text: sealed.text, hash: sealed.hash, preregText: prereg.text, preregHash: prereg.hash };
}
