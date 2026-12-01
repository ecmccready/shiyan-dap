/**
 * Level 3.1 adaptive efficiency on the 20-task continuity suite and on fresh seeds.
 * The preregistration hash is computed before the fresh suite runs.
 * Software operation counts stay separate from Icarus hardware-simulation microseconds.
 * Read-only with respect to the Level 4 plant and the frozen fixtures.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sha256Text, seal, stableJson } from "../hash";
import {
  ADJUST_RULE_V2,
  COORDINATION_RULE_V2,
  FRESH_SEEDS,
  INPUT_RULE_V2,
  PRIOR_SEEDS,
  SUCCESS_CONDITION_V2,
  adjustDepthV2,
  demonstrateRuleV2,
  preregistrationBody,
  problemFromTaskV2,
  selectInitialDepthV2,
  type V2Decision,
} from "./adaptive-v2";
import { adjustDepth, problemFromTask, selectInitialDepth, type AdaptiveAction, type AdaptiveDepth } from "./adaptive";
import {
  SOURCE_FIXTURE,
  SOURCE_FIXTURE_SHA256,
  STATUS_LABEL,
  loadHeldOutSource,
} from "./benchmark";
import { LEARNING_PASSES, LAMBDA, MU, OBJECTIVE_FORMULA, OBJECTIVE_UNIT_NOTE, STRATEGY_ORDER, type StrategyId, type TaskInput } from "./cell";
import { CoordinationMachine, type CoordinationMode, type Traffic } from "./coordination-machine";
import { DepthMachine, type TaggedTask, type TaskSignal } from "./depth-runner";

export const ADAPTIVE_V2_FIXTURE_PATH = "fixtures/capability/tetrahedral-adaptive-v2.json";
export const ADAPTIVE_V2_REPLAY_COMMAND = "npm run tetrahedral:adaptive-v2-benchmark";
export const ADAPTIVE_V2_CHECK_COMMAND = "npm run check:tetrahedral-adaptive-v2";
export const ADAPTIVE_V2_CRITICAL_PATH_LABEL =
  "modeled parallel critical path across the active depths in software simulation, not hardware wall time";

const WORKLOADS = [
  { id: "sparse", label: "Sparse (fraction 0.004, 8 frames)", fraction: 0.004, frames: 8, addr: [8, 10, 12] },
  { id: "modest", label: "Modest (fraction 0.05, 8 frames)", fraction: 0.05, frames: 8, addr: [8, 10, 12] },
  { id: "burst", label: "Full replacement (fraction 1, 2 frames)", fraction: 1, frames: 2, addr: [8, 10] },
  { id: "sustained", label: "Full replacement (fraction 1, 8 frames)", fraction: 1, frames: 8, addr: [8, 10] },
] as const;

const FROZEN_SELECTOR = {
  sparse: "hybrid",
  modest: "hybrid",
  burst: "n4-full-scan",
  sustained: "hybrid",
} as const satisfies Record<(typeof WORKLOADS)[number]["id"], StrategyId>;

const DEPTHS: readonly AdaptiveDepth[] = [1, 2, 3];

type Column = {
  readonly name: string;
  readonly depth: AdaptiveDepth | "adaptive" | "level3.1";
  readonly cells: number;
  readonly base_operations: number;
  readonly verification_operations: number;
  readonly coordination_operations: number;
  readonly sequential_total_operations: number;
  readonly modeled_parallel_critical_path_operations: number;
  readonly coordination_overhead_percent: number;
  readonly verified_useful_outcomes: number;
  readonly tasks: number;
  readonly selector_agreements: number;
  readonly reference_output_agreements: number;
  readonly probes_rejected: number;
  readonly final_E_prediction: number;
  readonly final_E_verification: number;
  readonly final_C_computation: number;
  readonly verified_useful_outcomes_per_1000_sequential_operations: number | null;
  readonly sequential_operations_per_verified_useful_outcome: number | null;
  readonly critical_path_operations_per_verified_useful_outcome: number | null;
};

function round6(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function columnOf(name: string, depth: Column["depth"], cells: number, parts: {
  base: number;
  verification: number;
  coordination: number;
  critical: number;
  verified: number;
  tasks: number;
  selector: number;
  reference: number;
  probes: number;
  prediction: number;
  evidence: number;
  finalBase: number;
}): Column {
  const sequential = parts.base + parts.verification + parts.coordination;
  const verified = parts.verified;
  return {
    name,
    depth,
    cells,
    base_operations: parts.base,
    verification_operations: parts.verification,
    coordination_operations: parts.coordination,
    sequential_total_operations: sequential,
    modeled_parallel_critical_path_operations: parts.critical,
    coordination_overhead_percent: sequential === 0 ? 0 : round6((parts.coordination / sequential) * 100),
    verified_useful_outcomes: verified,
    tasks: parts.tasks,
    selector_agreements: parts.selector,
    reference_output_agreements: parts.reference,
    probes_rejected: parts.probes,
    final_E_prediction: parts.prediction,
    final_E_verification: parts.evidence,
    final_C_computation: parts.finalBase,
    verified_useful_outcomes_per_1000_sequential_operations: sequential === 0 ? null : round6((verified / sequential) * 1000),
    sequential_operations_per_verified_useful_outcome: verified === 0 ? null : round6(sequential / verified),
    critical_path_operations_per_verified_useful_outcome: verified === 0 ? null : round6(parts.critical / verified),
  };
}

function useful(signal: TaskSignal): boolean {
  return signal.referenceAgreement && signal.probeRejected && signal.verified && signal.committed;
}

function runFixed(tasks: readonly TaggedTask[], depth: AdaptiveDepth, mode: CoordinationMode) {
  const machine = new CoordinationMachine(depth, `fixed-${depth}-${mode}`, mode);
  let base = 0;
  let verification = 0;
  let coordination = 0;
  let critical = 0;
  let last: ReturnType<CoordinationMachine["run"]> | null = null;
  const series: number[] = [];
  for (let pass = 0; pass < LEARNING_PASSES; pass += 1) {
    last = machine.run(tasks);
    base += last.baseOperations;
    verification += last.verificationOperations;
    coordination += last.coordinationOperations;
    critical += last.criticalPathOperations;
    series.push(last.signals.filter((signal) => signal.selectorAgreement).length);
  }
  if (!last || last.signals.length !== tasks.length) throw new Error(`fixed depth ${depth} dropped a task`);
  const probes = last.signals.filter((signal) => signal.probeRejected).length;
  const selector = last.signals.filter((signal) => signal.selectorAgreement).length;
  const reference = last.signals.filter((signal) => signal.referenceAgreement).length;
  const verified = last.signals.filter(useful).length;
  const checks = last.gateChecks;
  return {
    column: columnOf(mode === "gated" ? "Fixed Level 3.1" : `Fixed Level ${depth}`, mode === "gated" ? "level3.1" : depth, depth === 1 ? 1 : depth === 2 ? 4 : 16, {
      base,
      verification,
      coordination,
      critical,
      verified,
      tasks: tasks.length,
      selector,
      reference,
      probes,
      prediction: last.signals.filter((signal) => signal.disagreement).length / tasks.length,
      evidence: checks === 0 ? 0 : last.gateErrors / checks,
      finalBase: last.baseOperations,
    }),
    series,
    traffic: { ...machine.traffic },
    probes,
  };
}

type PassRow = {
  readonly pass: number;
  readonly base_operations: number;
  readonly verification_operations: number;
  readonly coordination_operations: number;
  readonly sequential_total_operations: number;
  readonly modeled_parallel_critical_path_operations: number;
  readonly active_depths: AdaptiveDepth[];
};

function runAdaptive(tasks: readonly TaggedTask[]) {
  const problems = tasks.map((item) => problemFromTaskV2(item.task, 1));
  const initial = problems.map((problem) => selectInitialDepthV2(problem));
  const machines = new Map<AdaptiveDepth, CoordinationMachine>();
  const trafficAt = new Map<AdaptiveDepth, Traffic>();
  const machineFor = (depth: AdaptiveDepth) => {
    const found = machines.get(depth);
    if (found) return found;
    const created = new CoordinationMachine(depth, `adaptive-v2-${depth}`, depth === 3 ? "gated" : "full");
    machines.set(depth, created);
    trafficAt.set(depth, { weightMessages: 0, weightMessagesSkipped: 0, evidenceMessages: 0 });
    return created;
  };
  const group = (depthOf: (index: number) => AdaptiveDepth) => {
    const groups = new Map<AdaptiveDepth, TaggedTask[]>(DEPTHS.map((depth) => [depth, []]));
    for (const task of tasks) groups.get(depthOf(task.index))!.push(task);
    return groups;
  };
  const runPass = (groups: Map<AdaptiveDepth, TaggedTask[]>) => {
    const depthRows = [];
    const signals: TaskSignal[] = [];
    let gateErrors = 0;
    let gateChecks = 0;
    for (const depth of DEPTHS) {
      const bucket = groups.get(depth) ?? [];
      if (bucket.length === 0) continue;
      const result = machineFor(depth).run(bucket);
      depthRows.push(result);
      signals.push(...result.signals);
      gateErrors += result.gateErrors;
      gateChecks += result.gateChecks;
    }
    if (signals.length !== tasks.length) throw new Error("an adaptive pass dropped a task");
    const sequential = depthRows.reduce((sum, row) => sum + row.sequentialOperations, 0);
    const critical = depthRows.reduce((max, row) => Math.max(max, row.criticalPathOperations), 0);
    return {
      signals,
      gateErrors,
      gateChecks,
      base: depthRows.reduce((sum, row) => sum + row.baseOperations, 0),
      verification: depthRows.reduce((sum, row) => sum + row.verificationOperations, 0),
      coordination: depthRows.reduce((sum, row) => sum + row.coordinationOperations, 0),
      sequential,
      critical,
      active: depthRows.map((row) => row.depth),
    };
  };
  const first = runPass(group((index) => initial[index]!));
  const byIndex = new Map(first.signals.map((signal) => [signal.index, signal]));
  const decisions = tasks.map((item, index) => {
    const signal = byIndex.get(item.index);
    if (!signal) throw new Error(`missing intermediate signal ${item.index}`);
    const decision = adjustDepthV2(initial[index]!, problems[index]!, {
      verified: signal.verified,
      probeRejected: signal.probeRejected,
      disagreement: signal.disagreement,
      gateErrors: signal.gateErrors,
      margin: 0,
    });
    if (decision.initialL !== initial[index]) throw new Error("initial depth changed inside the adjustment");
    if (!decision.coldStart) throw new Error("the intermediate pass of a fresh machine must be a cold start");
    return { item, signal, decision };
  });
  const passes: PassRow[] = [{
    pass: 1,
    base_operations: first.base,
    verification_operations: first.verification,
    coordination_operations: first.coordination,
    sequential_total_operations: first.sequential,
    modeled_parallel_critical_path_operations: first.critical,
    active_depths: first.active,
  }];
  let last = first;
  for (let pass = 2; pass <= LEARNING_PASSES; pass += 1) {
    last = runPass(group((index) => decisions[index]!.decision.finalL));
    passes.push({
      pass,
      base_operations: last.base,
      verification_operations: last.verification,
      coordination_operations: last.coordination,
      sequential_total_operations: last.sequential,
      modeled_parallel_critical_path_operations: last.critical,
      active_depths: last.active,
    });
  }
  const finalByIndex = new Map(last.signals.map((signal) => [signal.index, signal]));
  const finalSignals = tasks.map((item) => {
    const signal = finalByIndex.get(item.index);
    if (!signal) throw new Error(`missing final signal ${item.index}`);
    return signal;
  });
  const verified = finalSignals.filter(useful).length;
  const selector = finalSignals.filter((signal) => signal.selectorAgreement).length;
  const reference = finalSignals.filter((signal) => signal.referenceAgreement).length;
  const probes = finalSignals.filter((signal) => signal.probeRejected).length;
  const disagreements = finalSignals.filter((signal) => signal.disagreement).length;
  const column = columnOf("Adaptive v2", "adaptive", 16, {
    base: passes.reduce((sum, pass) => sum + pass.base_operations, 0),
    verification: passes.reduce((sum, pass) => sum + pass.verification_operations, 0),
    coordination: passes.reduce((sum, pass) => sum + pass.coordination_operations, 0),
    critical: passes.reduce((sum, pass) => sum + pass.modeled_parallel_critical_path_operations, 0),
    verified,
    tasks: tasks.length,
    selector,
    reference,
    probes,
    prediction: disagreements / tasks.length,
    evidence: last.gateChecks === 0 ? 0 : last.gateErrors / last.gateChecks,
    finalBase: last.base,
  });
  const traces = decisions.map(({ item, signal, decision }) => {
    const finalSignal = finalByIndex.get(item.index)!;
    return {
      index: item.index,
      workload: item.task.workload,
      seed: item.task.seed,
      addr_w: item.task.addr_w,
      fraction: item.task.fraction,
      frames: item.task.frames,
      D: item.task.D,
      tokens: item.task.events,
      frozen_selector: item.task.predicted_strategy,
      inputs: decision.inputs,
      score: decision.score,
      margin: decision.margin,
      cold_start: decision.coldStart,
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
        verified_useful: useful(finalSignal),
      },
    };
  });
  const traffic = [...machines.entries()].map(([depth, machine]) => ({ depth, ...machine.traffic }));
  return { column, passes, traces, decisions, traffic };
}

function countDepths(values: readonly AdaptiveDepth[]): Record<AdaptiveDepth, number> {
  return { 1: values.filter((depth) => depth === 1).length, 2: values.filter((depth) => depth === 2).length, 3: values.filter((depth) => depth === 3).length };
}

function countActions(values: readonly AdaptiveAction[]): Record<AdaptiveAction, number> {
  return { hold: values.filter((action) => action === "hold").length, expand: values.filter((action) => action === "expand").length, contract: values.filter((action) => action === "contract").length };
}

function addressDepth(addr: number): number {
  if (addr === 8) return 256;
  if (addr === 10) return 1024;
  if (addr === 12) return 2048;
  throw new Error(`ADDR_W ${addr} is outside the frozen grid`);
}

function freshTasks(): TaggedTask[] {
  const rows: TaskInput[] = [];
  for (const plan of WORKLOADS) {
    for (const seed of FRESH_SEEDS) {
      if ((PRIOR_SEEDS as readonly number[]).includes(seed)) throw new Error(`fresh seed ${seed} collides with a prior seed`);
      for (const addr of plan.addr) {
        const D = addressDepth(addr);
        const replaced = Math.max(1, Math.round(plan.fraction * D));
        const strategy = FROZEN_SELECTOR[plan.id];
        const measure = { cycles: 0, wall_us: 0, wall_us_6: 0, bit_exact: true };
        rows.push({
          workload: plan.id,
          workload_label: plan.label,
          seed,
          addr_w: addr,
          fraction: plan.fraction,
          frames: plan.frames,
          D,
          events: plan.frames * replaced,
          predicted_strategy: strategy,
          measured_best: strategy,
          selected_wall_us: 0,
          selected_wall_us_6: 0,
          selected_cycles: 0,
          selected_bit_exact: true,
          strategies: { "event-driven": measure, "n4-full-scan": measure, hybrid: measure },
        });
      }
    }
  }
  return rows.map((task, index) => ({ task, index }));
}

function confirmFrozenSelector(root: string): void {
  const parsed: unknown = JSON.parse(readFileSync(join(root, SOURCE_FIXTURE), "utf8"));
  if (typeof parsed !== "object" || parsed === null) throw new Error("source fixture");
  const prediction = (parsed as { prediction?: { classes?: Record<string, { strategy?: string }> } }).prediction;
  if (!prediction?.classes) throw new Error("frozen selector classes are missing");
  for (const plan of WORKLOADS) {
    if (prediction.classes[plan.id]?.strategy !== FROZEN_SELECTOR[plan.id]) {
      throw new Error(`frozen selector for ${plan.id} does not match the committed prediction`);
    }
  }
}

type SimWeights = Record<StrategyId, [number, number, number]>;

function diagnoseV1(tasks: readonly TaggedTask[]) {
  const problems = tasks.map((item) => problemFromTask(item.task, 1));
  const initial = problems.map((problem) => selectInitialDepth(problem));
  const grouped = (depthOf: (index: number) => AdaptiveDepth) => {
    const groups = new Map<AdaptiveDepth, TaggedTask[]>(DEPTHS.map((depth) => [depth, []]));
    for (const task of tasks) groups.get(depthOf(task.index))!.push(task);
    return groups;
  };
  const run = (name: string, groups: Map<AdaptiveDepth, TaggedTask[]>, passes: number) => {
    const machines = new Map<AdaptiveDepth, DepthMachine>();
    let last = new Map<number, TaskSignal>();
    for (let pass = 0; pass < passes; pass += 1) {
      const signals: TaskSignal[] = [];
      for (const depth of DEPTHS) {
        const bucket = groups.get(depth) ?? [];
        if (bucket.length === 0) continue;
        const machine = machines.get(depth) ?? new DepthMachine(depth, `${name}-${depth}`);
        machines.set(depth, machine);
        signals.push(...machine.run(bucket).signals);
      }
      last = new Map(signals.map((signal) => [signal.index, signal]));
    }
    return last;
  };
  const intermediate = run("v1-intermediate", grouped((index) => initial[index]!), 1);
  const decisions = tasks.map((item, index) => {
    const signal = intermediate.get(item.index);
    if (!signal) throw new Error("v1 diagnosis dropped a task");
    return adjustDepth(initial[index]!, problems[index]!, {
      verified: signal.verified,
      probeRejected: signal.probeRejected,
      disagreement: signal.disagreement,
      gateErrors: signal.gateErrors,
    });
  });
  const finalSignals = run("v1-adjusted", grouped((index) => decisions[index]!.finalL), LEARNING_PASSES - 1);
  const cohort = tasks.filter((_, index) => decisions[index]!.finalL === 3);
  const scores = oscillate(cohort);
  const failures = tasks.filter((item) => useful(finalSignals.get(item.index)!) !== true).map((item) => {
    const decision = decisions[item.index]!;
    const finalSignal = finalSignals.get(item.index)!;
    const score = scores.get(item.index);
    return {
      index: item.index,
      workload: item.task.workload,
      seed: item.task.seed,
      addr_w: item.task.addr_w,
      fraction: item.task.fraction,
      frames: item.task.frames,
      D: item.task.D,
      tokens: item.task.events,
      classifier_features: [item.task.fraction, item.task.frames / 8, 1],
      frozen_selector: item.task.predicted_strategy,
      initialL: decision.initialL,
      action: decision.action,
      finalL: decision.finalL,
      v1_inputs: decision.inputs,
      v1_score: decision.score,
      v1_reason: decision.reason,
      intermediate_disagreement: intermediate.get(item.index)!.disagreement,
      final_selector_agreement: finalSignal.selectorAgreement,
      final_reference_agreement: finalSignal.referenceAgreement,
      final_probe_rejected: finalSignal.probeRejected,
      final_prediction: score?.predicted ?? null,
      final_scores: score?.scores ?? null,
    };
  });
  if (failures.length !== 4) throw new Error(`Adaptive v1 diagnosis expected 4 failures, found ${failures.length}`);
  if (!failures.every((item) => item.workload === "sustained" && item.final_prediction === "n4-full-scan" && item.frozen_selector === "hybrid")) {
    throw new Error("Adaptive v1 failures are not the four sustained tasks predicting n4-full-scan");
  }
  return {
    count: failures.length,
    summary: "All four Adaptive v1 misses are sustained tasks, seeds 53 and 59, ADDR_W 8 and 10. Each has fraction 1, 8 frames, and classifier features [1, 1, 1]. The frozen selector target is hybrid. v1's class prior puts them at Level 3. The intermediate pass is a cold start: every score is 0, the tie-break predicts event-driven, and the disagreement is that tie rather than a measured need for more cells. Burst tasks, features [1, 0.25, 1] and target n4-full-scan, expand into the same restarted Level 3 machine. Eight of the sixteen cells stay idle at zero weights. The shared mean of one burst update, one sustained update, and two zeros oscillates. On the seventh adjusted pass the sustained features score n4-full-scan above hybrid, so the commit misses the frozen selector. Fixed Level 1, Level 2, and the full 16-cell Level 3 do not make this thin mixture, and they agree on all 20 tasks. Sustained tasks alone also agree at every depth.",
    level3_cohort: cohort.map((item) => ({
      index: item.index,
      workload: item.task.workload,
      seed: item.task.seed,
      addr_w: item.task.addr_w,
      frozen_selector: item.task.predicted_strategy,
      classifier_features: [item.task.fraction, item.task.frames / 8, 1],
    })),
    tasks: failures,
  };
}

function oscillate(cohort: readonly TaggedTask[]): Map<number, { predicted: StrategyId; scores: Record<StrategyId, number> }> {
  const cells: SimWeights[] = Array.from({ length: 16 }, () => ({
    "event-driven": [0, 0, 0],
    "n4-full-scan": [0, 0, 0],
    hybrid: [0, 0, 0],
  }));
  const buckets: number[][][] = Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => [] as number[]));
  cohort.forEach((item, local) => {
    buckets[local % 4]![Math.floor(local / 4) % 4]!.push(item.index);
  });
  const byIndex = new Map(cohort.map((item) => [item.index, item.task]));
  let last = new Map<number, { predicted: StrategyId; scores: Record<StrategyId, number> }>();
  for (let pass = 0; pass < LEARNING_PASSES - 1; pass += 1) {
    const predictions = new Map<number, { predicted: StrategyId; scores: Record<StrategyId, number> }>();
    for (let cluster = 0; cluster < 4; cluster += 1) {
      for (let cell = 0; cell < 4; cell += 1) {
        const weights = cells[cluster * 4 + cell]!;
        for (const index of buckets[cluster]![cell]!) {
          const task = byIndex.get(index)!;
          const features = [task.fraction, task.frames / 8, 1];
          const scores = {} as Record<StrategyId, number>;
          for (const id of STRATEGY_ORDER) {
            scores[id] = weights[id][0] * features[0]! + weights[id][1] * features[1]! + weights[id][2] * features[2]!;
          }
          let predicted: StrategyId = STRATEGY_ORDER[0];
          for (const id of STRATEGY_ORDER) if (scores[id] > scores[predicted]) predicted = id;
          predictions.set(index, { predicted, scores });
          if (predicted !== task.predicted_strategy) {
            for (let component = 0; component < 3; component += 1) {
              weights[task.predicted_strategy][component] += features[component]!;
              weights[predicted][component] -= features[component]!;
            }
          }
        }
      }
    }
    const clusterMeans: SimWeights[] = [];
    for (let cluster = 0; cluster < 4; cluster += 1) {
      clusterMeans.push(meanOf([0, 1, 2, 3].map((cell) => cells[cluster * 4 + cell]!)));
    }
    const global = meanOf(clusterMeans);
    for (const cell of cells) {
      for (const id of STRATEGY_ORDER) cell[id] = [global[id][0], global[id][1], global[id][2]];
    }
    last = predictions;
  }
  return last;
}

function meanOf(group: readonly SimWeights[]): SimWeights {
  const out: SimWeights = { "event-driven": [0, 0, 0], "n4-full-scan": [0, 0, 0], hybrid: [0, 0, 0] };
  for (const id of STRATEGY_ORDER) {
    for (let component = 0; component < 3; component += 1) {
      out[id][component] = group.reduce((sum, item) => sum + item[id][component], 0) / group.length;
    }
  }
  return out;
}

function suiteReport(tasks: readonly TaggedTask[]) {
  const level1 = runFixed(tasks, 1, "full");
  const level2 = runFixed(tasks, 2, "full");
  const level3 = runFixed(tasks, 3, "full");
  const level31 = runFixed(tasks, 3, "gated");
  const adaptive = runAdaptive(tasks);
  for (const fixed of [level1, level2, level3, level31]) {
    if (fixed.probes !== tasks.length) throw new Error("a fixed depth failed to reject an unverified probe");
  }
  if (adaptive.column.probes_rejected !== tasks.length) throw new Error("adaptive v2 failed to reject an unverified probe");
  if (level31.column.coordination_operations >= level3.column.coordination_operations) {
    throw new Error("Level 3.1 did not reduce coordination");
  }
  if (level31.series.join(",") !== level3.series.join(",")) {
    throw new Error("Level 3.1 changed the agreement series");
  }
  return { level1, level2, level3, level31, adaptive };
}

function distributionOf(decisions: readonly V2Decision[]) {
  return {
    initial_depth: countDepths(decisions.map((decision) => decision.initialL)),
    final_depth: countDepths(decisions.map((decision) => decision.finalL)),
    actions: countActions(decisions.map((decision) => decision.action)),
    tasks: decisions.length,
  };
}

export function buildTetrahedralAdaptiveV2Fixture(root: string): { text: string; hash: string; preregistrationHash: string } {
  const preregistrationHash = sha256Text(stableJson(preregistrationBody()));
  const source = loadHeldOutSource(root);
  if (source.sha256 !== SOURCE_FIXTURE_SHA256) throw new Error("held-out source hash drifted");
  confirmFrozenSelector(root);
  const continuityTasks: TaggedTask[] = source.tasks.map((task, index) => ({ task, index }));
  const diagnosis = diagnoseV1(continuityTasks);
  const continuity = suiteReport(continuityTasks);
  if (continuity.level1.column.sequential_total_operations !== 34446) throw new Error("Level 1 continuity drifted");
  if (continuity.level2.column.sequential_total_operations !== 42612) throw new Error("Level 2 continuity drifted");
  if (continuity.level3.column.sequential_total_operations !== 70300) throw new Error("Level 3 continuity drifted");
  if (continuity.level3.column.coordination_operations !== 34224) throw new Error("Level 3 coordination drifted");
  if (continuity.level1.column.verified_useful_outcomes !== 20) throw new Error("Level 1 continuity is not 20 of 20");
  if (continuity.level2.column.verified_useful_outcomes !== 20) throw new Error("Level 2 continuity is not 20 of 20");
  if (continuity.level3.column.verified_useful_outcomes !== 20) throw new Error("Level 3 continuity is not 20 of 20");
  if (continuity.level31.column.verified_useful_outcomes !== 20) throw new Error("Level 3.1 continuity is not 20 of 20");

  const fresh = freshTasks();
  if (fresh.length !== FRESH_SEEDS.length * 10) throw new Error("fresh grid is not 10 tasks per seed");
  const freshSeeds = [...new Set(fresh.map((item) => item.task.seed))];
  if (freshSeeds.join(",") !== [...FRESH_SEEDS].join(",")) throw new Error("fresh seeds drifted");
  const freshReport = suiteReport(fresh);
  const freshAdaptive = freshReport.adaptive.column;
  const freshLevel2 = freshReport.level2.column;
  const accuracy = freshAdaptive.verified_useful_outcomes === fresh.length
    && freshLevel2.verified_useful_outcomes === fresh.length;
  const adaptiveRatio = freshAdaptive.sequential_operations_per_verified_useful_outcome;
  const level2Ratio = freshLevel2.sequential_operations_per_verified_useful_outcome;
  const cheaper = adaptiveRatio !== null && level2Ratio !== null && adaptiveRatio < level2Ratio;
  const met = accuracy && cheaper;
  const verdict = met ? "MET" : "NOT MET";
  const verdictReason = met
    ? `SUCCESS CONDITION MET. Adaptive v2 verified ${freshAdaptive.verified_useful_outcomes} of ${fresh.length} fresh tasks, matching the 100 percent bar, at ${adaptiveRatio} sequential operations per verified useful outcome against fixed Level 2 at ${level2Ratio}.`
    : `SUCCESS CONDITION NOT MET. Adaptive v2 verified ${freshAdaptive.verified_useful_outcomes} of ${fresh.length}. Fixed Level 2 verified ${freshLevel2.verified_useful_outcomes} of ${fresh.length}. Adaptive sequential operations per verified useful outcome: ${adaptiveRatio}. Fixed Level 2: ${level2Ratio}.`;

  const removed = continuity.level3.column.coordination_operations - continuity.level31.column.coordination_operations;
  const demonstrations = demonstrateRuleV2();
  const expected = [
    { name: "low-score-clean-hold", initialL: 1, action: "hold", finalL: 1 },
    { name: "oscillation-cold-start-contract", initialL: 3, action: "contract", finalL: 1 },
    { name: "separated-cold-start-step-down", initialL: 2, action: "contract", finalL: 1 },
    { name: "informative-disagree-expand", initialL: 2, action: "expand", finalL: 3 },
    { name: "unverified-probe-rejected", initialL: 1, action: "expand", finalL: 2 },
    { name: "resource-cap-blocks-expansion", initialL: 1, action: "hold", finalL: 1 },
  ];
  for (const item of expected) {
    const found = demonstrations.find((demo) => demo.name === item.name);
    if (!found || found.initialL !== item.initialL || found.action !== item.action || found.finalL !== item.finalL) {
      throw new Error(`rule demonstration ${item.name} did not match the declared outcome`);
    }
  }

  const publishedV1 = JSON.parse(readFileSync(join(root, "fixtures/capability/tetrahedral-adaptive-v1.json"), "utf8")) as {
    experiment: { sequential_total_operations: number; coordination_operations: number; base_operations: number; verification_operations: number; modeled_parallel_critical_path_operations: number };
    final_pass: { verified_useful_outcomes: number; reference_output_agreements: number; selector_agreements: number; probes_rejected: number; tasks: number; E_prediction: number; E_verification: number; C_computation: number };
  };

  const body = {
    format: "tetrahedral-adaptive-v2",
    status: STATUS_LABEL,
    level_name: "Level 3.1 — Adaptive Efficiency",
    power: "needs real board",
    physical_validation: "not yet physically validated",
    physical_fpga_or_chip_validation_claimed: false,
    physical_allocator: false,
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
    software_unit: "counted operations in a Node/TypeScript software simulation",
    hardware_unit: "hardware-simulation microseconds",
    units_are_not_directly_comparable: true,
    silicon_speedup_claimed: false,
    critical_path_label: ADAPTIVE_V2_CRITICAL_PATH_LABEL,
    critical_path_formula: "Within a pass, each active depth uses its own cell, cluster, or 16-cell critical path. The pass critical path is the maximum of those active depths. Passes are sequential. This is a software model, not hardware wall time.",
    software_host_timing: {
      stored: false,
      reason: "process.hrtime.bigint varies across runs and hosts. It is excluded so this fixture matches byte-for-byte on replay.",
    },
    preregistrationHash,
    preregistration: preregistrationBody(),
    fresh_seed_note: "Seeds 379, 1013, and 1069 have no prior occurrence in fixtures/ or scripts/. 137 occurs in scripts/scp-v015-cost-model.ts as a cited area constant, so it is not an untouched seed. Seeds 9 and 13 are not read. The fresh grid uses the frozen v0.3 workload fractions, frame counts, and address widths. The reference strategy is the committed class rule and is not refit. Icarus Verilog is not re-run. Cycles and wall times are not remeasured and are not classifier inputs. Bit-exact is the frozen grid rule for these workload and address pairs, not a new simulation.",
    input_rule: INPUT_RULE_V2,
    adjust_rule: ADJUST_RULE_V2,
    coordination_rule: COORDINATION_RULE_V2,
    success_condition: SUCCESS_CONDITION_V2,
    success: {
      verdict,
      met,
      reason: verdictReason,
      fresh_verified_useful_outcomes: freshAdaptive.verified_useful_outcomes,
      fresh_tasks: fresh.length,
      fresh_sequential_operations_per_verified_useful_outcome: adaptiveRatio,
      fixed_level_2_sequential_operations_per_verified_useful_outcome: level2Ratio,
    },
    v1_failure_diagnosis: diagnosis,
    coordination_reduction: {
      before: {
        source: "fixtures/capability/tetrahedral-cluster-l3-v1.json",
        coordination_operations: continuity.level3.column.coordination_operations,
        sequential_total_operations: continuity.level3.column.sequential_total_operations,
        overhead_percent: continuity.level3.column.coordination_overhead_percent,
        weight_messages: continuity.level3.traffic.weightMessages,
        evidence_messages: continuity.level3.traffic.evidenceMessages,
      },
      after: {
        coordination_operations: continuity.level31.column.coordination_operations,
        sequential_total_operations: continuity.level31.column.sequential_total_operations,
        overhead_percent: continuity.level31.column.coordination_overhead_percent,
        weight_messages: continuity.level31.traffic.weightMessages,
        weight_messages_skipped: continuity.level31.traffic.weightMessagesSkipped,
        evidence_messages: continuity.level31.traffic.evidenceMessages,
        modeled_parallel_critical_path_operations: continuity.level31.column.modeled_parallel_critical_path_operations,
      },
      coordination_operations_removed: removed,
      coordination_reduction_percent: round6((removed / continuity.level3.column.coordination_operations) * 100),
      agreement_series: continuity.level3.series,
      agreement_series_unchanged: true,
      probes_rejected: continuity.level31.probes,
      probes_rejected_of: continuityTasks.length,
      base_operations_unchanged: continuity.level3.column.base_operations === continuity.level31.column.base_operations,
      verification_operations_unchanged: continuity.level3.column.verification_operations === continuity.level31.column.verification_operations,
    },
    rule_demonstrations: demonstrations,
    continuity: {
      seeds: [53, 59],
      tasks: continuityTasks.length,
      note: "Continuity on the original 20 tasks. This is not the fresh-seed success condition. Adaptive v1 numbers are copied from the frozen fixture.",
      fixed_level_1: continuity.level1.column,
      fixed_level_2: continuity.level2.column,
      fixed_level_3: continuity.level3.column,
      fixed_level_3_1: continuity.level31.column,
      adaptive_v2: continuity.adaptive.column,
      adaptive_v1: {
        name: "Adaptive v1",
        depth: "adaptive",
        sequential_total_operations: publishedV1.experiment.sequential_total_operations,
        coordination_operations: publishedV1.experiment.coordination_operations,
        base_operations: publishedV1.experiment.base_operations,
        verification_operations: publishedV1.experiment.verification_operations,
        modeled_parallel_critical_path_operations: publishedV1.experiment.modeled_parallel_critical_path_operations,
        verified_useful_outcomes: publishedV1.final_pass.verified_useful_outcomes,
        tasks: publishedV1.final_pass.tasks,
        selector_agreements: publishedV1.final_pass.selector_agreements,
        reference_output_agreements: publishedV1.final_pass.reference_output_agreements,
        probes_rejected: publishedV1.final_pass.probes_rejected,
        final_E_prediction: publishedV1.final_pass.E_prediction,
        final_E_verification: publishedV1.final_pass.E_verification,
        final_C_computation: publishedV1.final_pass.C_computation,
        sequential_operations_per_verified_useful_outcome: round6(publishedV1.experiment.sequential_total_operations / publishedV1.final_pass.verified_useful_outcomes),
      },
      distribution: distributionOf(continuity.adaptive.decisions.map((item) => item.decision)),
      passes: continuity.adaptive.passes,
      traffic: continuity.adaptive.traffic,
    },
    fresh: {
      seeds: [...FRESH_SEEDS],
      tasks: fresh.length,
      grid: "10 tasks per seed: sparse and modest at ADDR_W 8, 10, and 12; burst and sustained at ADDR_W 8 and 10.",
      bit_exact_resimulated: false,
      measured_best_remeasured: false,
      fixed_level_1: freshReport.level1.column,
      fixed_level_2: freshReport.level2.column,
      fixed_level_3: freshReport.level3.column,
      fixed_level_3_1: freshReport.level31.column,
      adaptive_v2: freshReport.adaptive.column,
      distribution: distributionOf(freshReport.adaptive.decisions.map((item) => item.decision)),
      passes: freshReport.adaptive.passes,
      traffic: freshReport.adaptive.traffic,
      agreement_series: {
        fixed_level_1: freshReport.level1.series,
        fixed_level_2: freshReport.level2.series,
        fixed_level_3: freshReport.level3.series,
        fixed_level_3_1: freshReport.level31.series,
      },
    },
    traces: {
      continuity: continuity.adaptive.traces,
      fresh: freshReport.adaptive.traces,
    },
    virtual_chip: {
      unit: "hardware-simulation microseconds",
      continuity_suite_wall_us_6: source.suite_wall_us_6,
      fresh_suite_wall_us: null,
      note: "The continuity wall is copied from the committed v0.3 record and is not an operation count. Fresh seeds were not simulated in Icarus, so no fresh hardware-simulation microseconds are claimed.",
    },
    replay: {
      command: ADAPTIVE_V2_REPLAY_COMMAND,
      check: ADAPTIVE_V2_CHECK_COMMAND,
      fixture: ADAPTIVE_V2_FIXTURE_PATH,
    },
  };
  const sealed = seal(body, "fixture_sha256");
  return { ...sealed, preregistrationHash };
}
