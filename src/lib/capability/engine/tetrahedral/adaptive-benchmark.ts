/**
 * Fixed depth against adaptive depth on the 20 committed v0.3 held-out tasks.
 * Software operation counts stay separate from Icarus hardware-simulation microseconds.
 * Read-only with respect to the Level 4 plant and the frozen fixtures.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { seal } from "../hash";
import {
  ADJUST_RULE,
  BENCHMARK_RESOURCES,
  INPUT_RULE,
  adjustDepth,
  demonstrateRule,
  problemFromTask,
  selectInitialDepth,
  type AdaptiveAction,
  type AdaptiveDepth,
} from "./adaptive";
import {
  SOURCE_FIXTURE,
  SOURCE_FIXTURE_SHA256,
  STATUS_LABEL,
  loadHeldOutSource,
} from "./benchmark";
import { LEARNING_PASSES, LAMBDA, MU, OBJECTIVE_FORMULA, OBJECTIVE_UNIT_NOTE } from "./cell";
import { DepthMachine, type TaggedTask, type TaskSignal } from "./depth-runner";
import { LEVEL3_FIXTURE_PATH } from "./level3-benchmark";

export const ADAPTIVE_FIXTURE_PATH = "fixtures/capability/tetrahedral-adaptive-v1.json";
export const ADAPTIVE_REPLAY_COMMAND = "npm run tetrahedral:adaptive-benchmark";
export const ADAPTIVE_CHECK_COMMAND = "npm run check:tetrahedral-adaptive";
export const ADAPTIVE_CRITICAL_PATH_LABEL =
  "modeled parallel critical path across the active depths in software simulation, not hardware wall time";

const ONE_CELL_FIXTURE = "fixtures/capability/tetrahedral-cell-v1.json";
const LEVEL2_FIXTURE = "fixtures/capability/tetrahedral-cluster-l2-v1.json";
const ONE_CELL_SHA256 = "057b2472b65aa9430535180bafa08ad92dbb197b00efdf6db5457e378f52b528";
const LEVEL2_SHA256 = "eb6c223f81ade810031df2d919795755a5dbf8072a27f62de8b6e9afb0fb8d80";

const DEPTHS: readonly AdaptiveDepth[] = [1, 2, 3];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function num(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(label);
  return value;
}

type FixedColumn = {
  readonly depth: AdaptiveDepth | "adaptive";
  readonly cells: number;
  readonly base_operations: number;
  readonly verification_operations: number;
  readonly coordination_operations: number;
  readonly sequential_total_operations: number;
  readonly modeled_parallel_critical_path_operations: number;
  readonly verified_useful_outcomes: number;
  readonly tasks: number;
  readonly selector_agreements: number;
  readonly reference_output_agreements: number;
  readonly probes_rejected: number;
  readonly final_E_prediction: number;
  readonly final_E_verification: number;
  readonly final_C_computation: number;
};

function costOf(column: Pick<FixedColumn, "base_operations" | "coordination_operations" | "verification_operations" | "sequential_total_operations" | "modeled_parallel_critical_path_operations" | "verified_useful_outcomes">) {
  const numerator = column.base_operations + column.coordination_operations + column.verification_operations;
  if (numerator !== column.sequential_total_operations) throw new Error("sequential cost is not compute plus communication plus verification");
  const verified = column.verified_useful_outcomes;
  return {
    C_compute: column.base_operations,
    C_communication: column.coordination_operations,
    C_verification: column.verification_operations,
    verified_useful_outcomes: verified,
    sequential_operations: numerator,
    modeled_parallel_critical_path_operations: column.modeled_parallel_critical_path_operations,
    sequential_cost_per_verified_outcome: verified === 0 ? null : numerator / verified,
    critical_path_cost_per_verified_outcome: verified === 0 ? null : column.modeled_parallel_critical_path_operations / verified,
    unit: "counted operations in a Node/TypeScript software simulation per independently verified successful result",
    definition: "An independently verified successful result is a final-pass task whose reference output agrees, whose evidence was verified, and whose unverified probe was rejected. The numerator is every counted operation across all learning passes. It is not a hardware-simulation microsecond.",
  };
}

function readFixed(root: string): { level1: FixedColumn; level2: FixedColumn; level3: FixedColumn } {
  const one = JSON.parse(readFileSync(join(root, ONE_CELL_FIXTURE), "utf8")) as unknown;
  const two = JSON.parse(readFileSync(join(root, LEVEL2_FIXTURE), "utf8")) as unknown;
  const three = JSON.parse(readFileSync(join(root, LEVEL3_FIXTURE_PATH), "utf8")) as unknown;
  if (!isRecord(one) || !isRecord(two) || !isRecord(three)) throw new Error("fixed-depth fixture shape");
  if (one.fixture_sha256 !== ONE_CELL_SHA256) throw new Error("Level 1 fixture hash drifted");
  if (two.fixture_sha256 !== LEVEL2_SHA256) throw new Error("Level 2 fixture hash drifted");
  if (two.level_3_measured !== false) throw new Error("Level 2 fixture must keep Level 3 unmeasured");
  const cell = one.tetrahedral_cell;
  const oneCorrect = one.correctness;
  if (!isRecord(cell) || !isRecord(cell.experiment) || !isRecord(cell.final_pass) || !isRecord(oneCorrect)) {
    throw new Error("Level 1 shape");
  }
  const oneBase = num(cell.experiment.base_operations, "L1 base");
  const oneVerification = num(cell.experiment.verification_operations, "L1 verification");
  const level1: FixedColumn = {
    depth: 1,
    cells: 1,
    base_operations: oneBase,
    verification_operations: oneVerification,
    coordination_operations: 0,
    sequential_total_operations: oneBase + oneVerification,
    modeled_parallel_critical_path_operations: oneBase + oneVerification,
    verified_useful_outcomes: num(oneCorrect.reference_output_agreements, "L1 reference"),
    tasks: num(oneCorrect.tasks, "L1 tasks"),
    selector_agreements: num(oneCorrect.selector_agreements, "L1 selector"),
    reference_output_agreements: num(oneCorrect.reference_output_agreements, "L1 reference"),
    probes_rejected: num(oneCorrect.probes_rejected, "L1 probes"),
    final_E_prediction: num(cell.final_pass.E_prediction, "L1 E_prediction"),
    final_E_verification: num(cell.final_pass.E_verification, "L1 E_verification"),
    final_C_computation: num(cell.final_pass.C_computation, "L1 C"),
  };
  if (!isRecord(two.experiment) || !isRecord(two.final_pass) || !isRecord(two.correctness)) throw new Error("Level 2 shape");
  const level2: FixedColumn = {
    depth: 2,
    cells: 4,
    base_operations: num(two.experiment.base_operations, "L2 base"),
    verification_operations: num(two.experiment.verification_operations, "L2 verification"),
    coordination_operations: num(two.experiment.coordination_operations, "L2 coordination"),
    sequential_total_operations: num(two.experiment.sequential_total_operations, "L2 sequential"),
    modeled_parallel_critical_path_operations: num(two.experiment.critical_path_per_cell_operations, "L2 critical"),
    verified_useful_outcomes: num(two.correctness.reference_output_agreements, "L2 reference"),
    tasks: num(two.correctness.tasks, "L2 tasks"),
    selector_agreements: num(two.correctness.selector_agreements, "L2 selector"),
    reference_output_agreements: num(two.correctness.reference_output_agreements, "L2 reference"),
    probes_rejected: num(two.final_pass.probes_rejected, "L2 probes"),
    final_E_prediction: num(two.final_pass.E_prediction, "L2 E_prediction"),
    final_E_verification: num(two.final_pass.E_verification, "L2 E_verification"),
    final_C_computation: num(two.final_pass.C_computation, "L2 C"),
  };
  if (!isRecord(three.experiment) || !isRecord(three.final_pass) || !isRecord(three.correctness)) throw new Error("Level 3 shape");
  const level3: FixedColumn = {
    depth: 3,
    cells: 16,
    base_operations: num(three.experiment.base_operations, "L3 base"),
    verification_operations: num(three.experiment.verification_operations, "L3 verification"),
    coordination_operations: num(three.experiment.coordination_operations, "L3 coordination"),
    sequential_total_operations: num(three.experiment.sequential_total_operations, "L3 sequential"),
    modeled_parallel_critical_path_operations: num(three.experiment.modeled_parallel_critical_path_operations, "L3 critical"),
    verified_useful_outcomes: num(three.correctness.reference_output_agreements, "L3 reference"),
    tasks: num(three.correctness.tasks, "L3 tasks"),
    selector_agreements: num(three.correctness.selector_agreements, "L3 selector"),
    reference_output_agreements: num(three.correctness.reference_output_agreements, "L3 reference"),
    probes_rejected: num(three.final_pass.probes_rejected, "L3 probes"),
    final_E_prediction: num(three.final_pass.E_prediction, "L3 E_prediction"),
    final_E_verification: num(three.final_pass.E_verification, "L3 E_verification"),
    final_C_computation: num(three.final_pass.C_computation, "L3 C"),
  };
  return { level1, level2, level3 };
}

function groupOf(tasks: readonly TaggedTask[], depthOf: (index: number) => AdaptiveDepth): Map<AdaptiveDepth, TaggedTask[]> {
  const groups = new Map<AdaptiveDepth, TaggedTask[]>(DEPTHS.map((depth) => [depth, []]));
  for (const task of tasks) groups.get(depthOf(task.index))!.push(task);
  return groups;
}

function runPhase(name: string, groups: Map<AdaptiveDepth, TaggedTask[]>, passes: number) {
  const machines = new Map<AdaptiveDepth, DepthMachine>();
  for (const depth of DEPTHS) {
    if ((groups.get(depth)?.length ?? 0) > 0) machines.set(depth, new DepthMachine(depth, `${name}-d${depth}`));
  }
  const rows = [];
  let lastSignals = new Map<number, TaskSignal>();
  for (let pass = 1; pass <= passes; pass += 1) {
    const depthRows = [];
    const signals: TaskSignal[] = [];
    for (const depth of DEPTHS) {
      const bucket = groups.get(depth) ?? [];
      if (bucket.length === 0) continue;
      const result = machines.get(depth)!.run(bucket);
      if (result.signals.length !== bucket.length) throw new Error(`depth ${depth} dropped a task`);
      depthRows.push({
        depth,
        tasks: result.tasks,
        base_operations: result.baseOperations,
        verification_operations: result.verificationOperations,
        coordination_operations: result.coordinationOperations,
        sequential_total_operations: result.sequentialOperations,
        modeled_parallel_critical_path_operations: result.criticalPathOperations,
        gate_errors: result.gateErrors,
        gate_checks: result.gateChecks,
      });
      signals.push(...result.signals);
    }
    const sequential = depthRows.reduce((sum, row) => sum + row.sequential_total_operations, 0);
    const critical = depthRows.reduce((max, row) => Math.max(max, row.modeled_parallel_critical_path_operations), 0);
    rows.push({
      phase: name,
      pass,
      depths: depthRows,
      base_operations: depthRows.reduce((sum, row) => sum + row.base_operations, 0),
      verification_operations: depthRows.reduce((sum, row) => sum + row.verification_operations, 0),
      coordination_operations: depthRows.reduce((sum, row) => sum + row.coordination_operations, 0),
      sequential_total_operations: sequential,
      modeled_parallel_critical_path_operations: critical,
      active_depths: depthRows.map((row) => row.depth),
    });
    lastSignals = new Map(signals.map((signal) => [signal.index, signal]));
  }
  return { rows, lastSignals };
}

function countDepths(values: readonly AdaptiveDepth[]): Record<AdaptiveDepth, number> {
  return {
    1: values.filter((depth) => depth === 1).length,
    2: values.filter((depth) => depth === 2).length,
    3: values.filter((depth) => depth === 3).length,
  };
}

function countActions(values: readonly AdaptiveAction[]): Record<AdaptiveAction, number> {
  return {
    hold: values.filter((action) => action === "hold").length,
    expand: values.filter((action) => action === "expand").length,
    contract: values.filter((action) => action === "contract").length,
  };
}

export function buildTetrahedralAdaptiveFixture(root: string): { text: string; hash: string } {
  const source = loadHeldOutSource(root);
  if (source.sha256 !== SOURCE_FIXTURE_SHA256) throw new Error("held-out source hash drifted");
  if (source.tasks.length !== 20) throw new Error("expected 20 held-out tasks");
  const fixed = readFixed(root);
  const tasks: TaggedTask[] = source.tasks.map((task, index) => ({ task, index }));
  const problems = tasks.map((item) => problemFromTask(item.task, BENCHMARK_RESOURCES));
  const initial = problems.map((problem) => selectInitialDepth(problem));
  const intermediate = runPhase("intermediate", groupOf(tasks, (index) => initial[index]!), 1);
  if (intermediate.lastSignals.size !== 20) throw new Error("the intermediate pass did not return every task");

  const decisions = tasks.map((item) => {
    const signal = intermediate.lastSignals.get(item.index);
    if (!signal) throw new Error(`missing intermediate signal ${item.index}`);
    const decision = adjustDepth(initial[item.index]!, problems[item.index]!, {
      verified: signal.verified,
      probeRejected: signal.probeRejected,
      disagreement: signal.disagreement,
      gateErrors: signal.gateErrors,
    });
    if (decision.initialL !== initial[item.index]) throw new Error("initial depth changed inside the adjustment");
    return { item, signal, decision };
  });
  const adjusted = runPhase("adjusted", groupOf(tasks, (index) => decisions[index]!.decision.finalL), LEARNING_PASSES - 1);
  if (adjusted.lastSignals.size !== 20) throw new Error("the adjusted passes did not return every task");

  const passes = [...intermediate.rows, ...adjusted.rows].map((row, index) => ({ ...row, pass: index + 1 }));
  if (passes.length !== LEARNING_PASSES) throw new Error("adaptive learning did not cover 8 passes");
  const experimentBase = passes.reduce((sum, pass) => sum + pass.base_operations, 0);
  const experimentVerification = passes.reduce((sum, pass) => sum + pass.verification_operations, 0);
  const experimentCoordination = passes.reduce((sum, pass) => sum + pass.coordination_operations, 0);
  const experimentSequential = passes.reduce((sum, pass) => sum + pass.sequential_total_operations, 0);
  const experimentCritical = passes.reduce((sum, pass) => sum + pass.modeled_parallel_critical_path_operations, 0);
  if (experimentSequential !== experimentBase + experimentVerification + experimentCoordination) {
    throw new Error("adaptive sequential total is missing an operation class");
  }

  const finalSignals = tasks.map((item) => {
    const signal = adjusted.lastSignals.get(item.index);
    if (!signal) throw new Error(`missing final signal ${item.index}`);
    return signal;
  });
  const verifiedUseful = finalSignals.filter((signal) =>
    signal.referenceAgreement && signal.probeRejected && signal.verified && signal.committed).length;
  const selectorAgreements = finalSignals.filter((signal) => signal.selectorAgreement).length;
  const referenceAgreements = finalSignals.filter((signal) => signal.referenceAgreement).length;
  const probesRejected = finalSignals.filter((signal) => signal.probeRejected).length;
  const intermediateProbesRejected = decisions.filter((item) => item.signal.probeRejected).length;
  const disagreements = finalSignals.filter((signal) => signal.disagreement).length;
  const finalPass = passes[passes.length - 1]!;
  const finalGateErrors = finalPass.depths.reduce((sum, row) => sum + row.gate_errors, 0);
  const finalGateChecks = finalPass.depths.reduce((sum, row) => sum + row.gate_checks, 0);
  const E_prediction = disagreements / tasks.length;
  const E_verification = finalGateChecks === 0 ? 0 : finalGateErrors / finalGateChecks;
  const adaptiveColumn: FixedColumn = {
    depth: "adaptive",
    cells: 16,
    base_operations: experimentBase,
    verification_operations: experimentVerification,
    coordination_operations: experimentCoordination,
    sequential_total_operations: experimentSequential,
    modeled_parallel_critical_path_operations: experimentCritical,
    verified_useful_outcomes: verifiedUseful,
    tasks: tasks.length,
    selector_agreements: selectorAgreements,
    reference_output_agreements: referenceAgreements,
    probes_rejected: probesRejected,
    final_E_prediction: E_prediction,
    final_E_verification: E_verification,
    final_C_computation: finalPass.base_operations,
  };

  const traces = decisions.map(({ item, signal, decision }) => {
    const finalSignal = adjusted.lastSignals.get(item.index)!;
    return {
      index: item.index,
      workload: item.task.workload,
      seed: item.task.seed,
      addr_w: item.task.addr_w,
      fraction: item.task.fraction,
      frames: item.task.frames,
      inputs: decision.inputs,
      score: decision.score,
      resource_cap: decision.resourceCap,
      initialL: decision.initialL,
      adjustedL: decision.adjustedL,
      finalL: decision.finalL,
      action: decision.action,
      reason: decision.reason,
      intermediate: {
        verified: signal.verified,
        probe_rejected: signal.probeRejected,
        disagreement: signal.disagreement,
        gate_errors: signal.gateErrors,
      },
      final: {
        verified: finalSignal.verified,
        probe_rejected: finalSignal.probeRejected,
        disagreement: finalSignal.disagreement,
        selector_agreement: finalSignal.selectorAgreement,
        reference_output_agreement: finalSignal.referenceAgreement,
        committed: finalSignal.committed,
        verified_useful: finalSignal.referenceAgreement && finalSignal.probeRejected && finalSignal.verified && finalSignal.committed,
      },
    };
  });

  const demonstrations = demonstrateRule();
  const expectedDemonstrations = [
    { name: "low-score-clean-hold", initialL: 1, action: "hold", finalL: 1 },
    { name: "mid-score-clean-contract", initialL: 2, action: "contract", finalL: 1 },
    { name: "mid-score-disagree-expand", initialL: 2, action: "expand", finalL: 3 },
    { name: "unverified-probe-rejected", initialL: 1, action: "expand", finalL: 2 },
    { name: "resource-cap-blocks-expansion", initialL: 1, action: "hold", finalL: 1 },
  ];
  for (const expected of expectedDemonstrations) {
    const found = demonstrations.find((item) => item.name === expected.name);
    if (!found || found.initialL !== expected.initialL || found.action !== expected.action || found.finalL !== expected.finalL) {
      throw new Error(`rule demonstration ${expected.name} did not match the declared outcome`);
    }
    if (expected.name === "unverified-probe-rejected" && !found.reason.includes("unverified probe")) {
      throw new Error("the probe demonstration does not say the probe was rejected");
    }
  }

  const body = {
    format: "tetrahedral-adaptive-v1",
    status: STATUS_LABEL,
    level_name: "Adaptive Scaling",
    power: "needs real board",
    physical_validation: "not yet physically validated",
    physical_fpga_or_chip_validation_claimed: false,
    physical_allocator: false,
    replaces_fixed_depth: false,
    acquisition_gate: { status_line: "LOCKED", met_count: 0, condition_count: 5 },
    automatic_charging: false,
    contains_phi: false,
    clinical_claims: false,
    level_4_writes: false,
    not_a_tpu_challenge: true,
    objective_formula: OBJECTIVE_FORMULA,
    lambda: LAMBDA,
    mu: MU,
    objective_unit_note: OBJECTIVE_UNIT_NOTE,
    sample_note:
      "Adaptive depth and the fixed depths use the same 20 committed v0.3 held-out tasks, seeds 53 and 59. Agreement is in-sample. It is not a second held-out trial and it does not retune the frozen selector. Seeds 9 and 13 are not read. The intermediate pass does not carry its weights into the adjusted depth. Counted software operations are not hardware-simulation microseconds.",
    input_rule: INPUT_RULE,
    adjust_rule: ADJUST_RULE,
    critical_path_label: ADAPTIVE_CRITICAL_PATH_LABEL,
    critical_path_formula:
      "Within a pass, each active depth uses its own cell, cluster, or 16-cell critical path. Depths do not feed each other in that pass, so the pass depth is the maximum of the active depths. Passes are sequential. An idle depth costs nothing. This is a software model, not hardware wall time.",
    software_unit: "counted operations in a Node/TypeScript software simulation",
    hardware_unit: "hardware-simulation microseconds",
    units_are_not_directly_comparable: true,
    silicon_speedup_claimed: false,
    software_host_timing: {
      stored: false,
      reason: "process.hrtime.bigint varies across runs and hosts. It is excluded so this fixture matches byte-for-byte on replay.",
    },
    hash_note: "fixture_sha256 is the SHA-256 of the canonical JSON body with that field removed. The file SHA-256 covers the sealed file and is locked by scripts/check-tetrahedral-adaptive.ts.",
    source: {
      fixture: SOURCE_FIXTURE,
      fixture_sha256: source.sha256,
      seeds: [53, 59],
      tasks: 20,
      iverilog: source.iverilog,
      note: "Committed v0.3 numbers are copied. The file is not modified. Icarus Verilog is not re-run. Seeds 9 and 13 are not read.",
    },
    fixed_depth_fixtures: {
      level_1: { fixture: ONE_CELL_FIXTURE, fixture_sha256: ONE_CELL_SHA256 },
      level_2: { fixture: LEVEL2_FIXTURE, fixture_sha256: LEVEL2_SHA256 },
      level_3: { fixture: LEVEL3_FIXTURE_PATH, fixture_sha256: JSON.parse(readFileSync(join(root, LEVEL3_FIXTURE_PATH), "utf8")).fixture_sha256 },
    },
    virtual_chip: {
      unit: "hardware-simulation microseconds",
      simulator_label: "Icarus Verilog 12.0 simulation",
      suite_wall_us_6: source.suite_wall_us_6,
      tasks: source.suite_cells,
      note: "The held-out suite wall is copied from fixtures/capability/adaptive-compute-v03.json. It is not a software operation count and it is not an adaptive-depth result. ADDR_W 12 full-replacement figures stay in the Level 3 fixture.",
    },
    distribution: {
      initial_depth: countDepths(traces.map((trace) => trace.initialL)),
      final_depth: countDepths(traces.map((trace) => trace.finalL)),
      actions: countActions(traces.map((trace) => trace.action)),
      tasks: traces.length,
    },
    rule_demonstrations: demonstrations,
    traces,
    passes,
    experiment: adaptiveColumn,
    final_pass: {
      E_prediction,
      E_verification,
      C_computation: finalPass.base_operations,
      objective: E_prediction + LAMBDA * E_verification + MU * finalPass.base_operations,
      selector_agreements: selectorAgreements,
      reference_output_agreements: referenceAgreements,
      probes_rejected: probesRejected,
      tasks: tasks.length,
      verified_useful_outcomes: verifiedUseful,
      intermediate_probes_rejected: intermediateProbesRejected,
    },
    comparison: {
      software_unit: "counted operations in a Node/TypeScript software simulation",
      hardware_unit: "hardware-simulation microseconds",
      hardware_wall_us_not_used_in_op_counts: true,
      fixed_level_1: fixed.level1,
      fixed_level_2: fixed.level2,
      fixed_level_3: fixed.level3,
      adaptive: adaptiveColumn,
      cost_per_verified_outcome: {
        fixed_level_1: costOf(fixed.level1),
        fixed_level_2: costOf(fixed.level2),
        fixed_level_3: costOf(fixed.level3),
        adaptive: costOf(adaptiveColumn),
      },
      note: "Fixed Level 1, Level 2, and Level 3 each run all 20 tasks at that depth for 8 passes. Adaptive runs one intermediate pass at the chosen depth and seven passes at the adjusted depth. A smaller adaptive total means tasks that did not need the 16-cell machine were not charged its coordination. It is not a silicon speedup. Hardware-simulation microseconds stay in the virtual-chip field.",
    },
    replay: {
      command: ADAPTIVE_REPLAY_COMMAND,
      check: ADAPTIVE_CHECK_COMMAND,
      fixture: ADAPTIVE_FIXTURE_PATH,
    },
  };
  return seal(body, "fixture_sha256");
}
