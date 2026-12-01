/**
 * Pre-registered superlinear-leverage experiment.
 * The preregistration body is sealed before DepthEvaluator runs.
 * This module does not write Level 4 and does not change frozen fixtures.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { seal, sha256Text, stableJson } from "./hash";
import { buildGoverningRatios, type GoverningRatio } from "./governing-ratios";
import { STATUS_LABEL } from "./tetrahedral/benchmark";
import type { StrategyId } from "./tetrahedral/cell";
import type { ViewPoint } from "./tetrahedral/adaptive-v3";
import {
  Codebook,
  DepthEvaluator,
  PROTOTYPES,
  majorityStrategy,
  pooledStrategy,
  referenceStrategy,
  residueStrategy,
} from "./tetrahedral/regime-runner";
import { CLEAN_EPSILONS, COUPLED_PATTERNS, HIERARCHICAL_PATTERNS } from "./tetrahedral/regime-suite";

export const FRESH_SEEDS = [900061, 900089, 900103] as const;
export const EXCLUDED_SEEDS = [9, 13, 53, 59, 379, 1013, 1069, 4547, 4583, 4597, 4637] as const;
export const CLEAN_COPIES = 1;
export const COUPLED_COPIES = 1;
export const RESOURCE_RATIO_MAX = 2;
export const OUTCOME_RATIO_GREATER_THAN = 2;
export const EFFICIENCY_GAIN_MIN = 1.5;
export const PREREG_PATH = "fixtures/capability/superlinear-leverage-v1-prereg.json";
export const FIXTURE_PATH = "fixtures/capability/superlinear-leverage-v1.json";
export const REPLAY_COMMAND = "npm run capability:superlinear-leverage";
export const CHECK_COMMAND = "npm run check:superlinear-leverage";

const LABELS = ["event-driven", "n4-full-scan", "hybrid"] as const;

export type RegimeName = "level1-beneficial" | "level2-beneficial" | "level3-beneficial";

type SuiteTask = {
  readonly taskId: string;
  readonly seed: number;
  readonly regime: RegimeName;
  readonly expectedBeneficialDepth: 1 | 2 | 3;
  readonly groups: readonly (readonly ViewPoint[])[];
  readonly reference: StrategyId;
};

type Arm = {
  readonly name: string;
  readonly depth: 1 | 2;
  readonly cells: number;
  readonly base_operations: number;
  readonly verification_operations: number;
  readonly coordination_operations: number;
  readonly sequential_total_operations: number;
  readonly modeled_parallel_critical_path_operations: number;
  readonly verified_useful_outcomes: number;
  readonly tasks: number;
  readonly probes_rejected: number;
  readonly verified_useful_outcomes_per_1000_sequential_operations: number | null;
  readonly by_regime: Record<RegimeName, { readonly tasks: number; readonly verified_useful_outcomes: number }>;
};

export type SuperlinearExperiment = {
  readonly seeds: readonly number[];
  readonly tasks: number;
  readonly level_1: Arm;
  readonly level_2: Arm;
  readonly resource_ratio: number;
  readonly verified_outcome_ratio: number | null;
  readonly verified_per_1000_sequential_level_1: number | null;
  readonly verified_per_1000_sequential_level_2: number | null;
  readonly efficiency_gain: number | null;
  readonly probe_rejection_rate: number;
  readonly probes_offered: number;
  readonly probes_rejected: number;
  readonly unverified_probes_committed: number;
  readonly regression_tasks: number;
  readonly conditions: {
    readonly resource: boolean;
    readonly outcomes: boolean;
    readonly efficiency: boolean;
    readonly probes: boolean;
    readonly regression: boolean;
  };
  readonly verdict: "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";
  readonly reason: string;
  readonly caveat: string;
  readonly task_rows: readonly {
    readonly taskId: string;
    readonly seed: number;
    readonly regime: RegimeName;
    readonly level1_verified: boolean;
    readonly level2_verified: boolean;
    readonly level1_probe_rejected: boolean;
    readonly level2_probe_rejected: boolean;
    readonly level1_sequential_operations: number;
    readonly level2_sequential_operations: number;
  }[];
};

function coupledGroup(majority: StrategyId, outlier: ViewPoint): readonly ViewPoint[] {
  const center = PROTOTYPES[majority];
  return [outlier, center, center, center];
}

function assertSeparation(task: SuiteTask, book: Codebook): void {
  const flat = task.groups.flat();
  const pool = pooledStrategy(flat.map((view) => book.scores(view)));
  const first = task.groups[0] ?? [];
  const anchor = first[0];
  if (!anchor) throw new Error(`${task.taskId} has no view`);
  const level2Votes = (first.length >= 4 ? first.slice(0, 4) : [anchor, anchor, anchor, anchor]).map((view) => book.classify(view));
  const level2 = majorityStrategy(level2Votes);
  const level3 = task.groups.length >= 4 && task.groups.every((group) => group.length >= 4)
    ? residueStrategy(task.groups.slice(0, 4).map((group) => majorityStrategy(group.slice(0, 4).map((view) => book.classify(view)))))
    : residueStrategy([level2, level2, level2, level2]);
  const reference = referenceStrategy(task.groups, (view) => book.classify(view));
  if (reference !== task.reference) throw new Error(`${task.taskId} reference drifted`);
  if (task.expectedBeneficialDepth === 1 && !(pool === reference && level2 === reference && level3 === reference)) {
    throw new Error(`${task.taskId} is not solved by every depth`);
  }
  if (task.expectedBeneficialDepth === 2 && !(pool !== reference && level2 === reference && level3 === reference)) {
    throw new Error(`${task.taskId} is not a Level 2 geometry`);
  }
  if (task.expectedBeneficialDepth === 3 && !(pool !== reference && level2 !== reference && level3 === reference)) {
    throw new Error(`${task.taskId} is not a Level 3 geometry`);
  }
}

export function buildSuperlinearSuite(book = new Codebook("superlinear-suite")): readonly SuiteTask[] {
  const tasks: SuiteTask[] = [];
  FRESH_SEEDS.forEach((seed, seedIndex) => {
    if ((EXCLUDED_SEEDS as readonly number[]).includes(seed)) throw new Error(`seed ${seed} is excluded`);
    let local = 0;
    for (let copy = 0; copy < CLEAN_COPIES; copy += 1) {
      for (const label of LABELS) {
        for (const epsilon of CLEAN_EPSILONS) {
          const proto = PROTOTYPES[label];
          const groups = [[{ x: proto.x + epsilon, y: proto.y - epsilon * 0.5 }]];
          const task: SuiteTask = {
            taskId: `sl-${seed}-clean-${local}`,
            seed,
            regime: "level1-beneficial",
            expectedBeneficialDepth: 1,
            groups,
            reference: referenceStrategy(groups, (view) => book.classify(view)),
          };
          assertSeparation(task, book);
          tasks.push(task);
          local += 1;
        }
      }
    }
    for (let copy = 0; copy < COUPLED_COPIES; copy += 1) {
      for (const pattern of COUPLED_PATTERNS) {
        const groups = [coupledGroup(pattern.majority, pattern.outlier)];
        const task: SuiteTask = {
          taskId: `sl-${seed}-coupled-${local}`,
          seed,
          regime: "level2-beneficial",
          expectedBeneficialDepth: 2,
          groups,
          reference: referenceStrategy(groups, (view) => book.classify(view)),
        };
        assertSeparation(task, book);
        tasks.push(task);
        local += 1;
      }
    }
    const hierarchical = HIERARCHICAL_PATTERNS[seedIndex];
    if (!hierarchical) throw new Error(`no hierarchical pattern for seed index ${seedIndex}`);
    const groups = hierarchical.map((group) => coupledGroup(group.majority, group.outlier));
    const task: SuiteTask = {
      taskId: `sl-${seed}-hierarchical-${local}`,
      seed,
      regime: "level3-beneficial",
      expectedBeneficialDepth: 3,
      groups,
      reference: referenceStrategy(groups, (view) => book.classify(view)),
    };
    assertSeparation(task, book);
    tasks.push(task);
  });
  return tasks;
}

function emptyRegimes(): Record<RegimeName, { tasks: number; verified_useful_outcomes: number }> {
  return {
    "level1-beneficial": { tasks: 0, verified_useful_outcomes: 0 },
    "level2-beneficial": { tasks: 0, verified_useful_outcomes: 0 },
    "level3-beneficial": { tasks: 0, verified_useful_outcomes: 0 },
  };
}

function perThousand(verified: number, sequential: number): number | null {
  if (sequential === 0) return null;
  return (verified / sequential) * 1000;
}

function runFixed(tasks: readonly SuiteTask[], depth: 1 | 2): {
  arm: Arm;
  rows: { verified: boolean; probeRejected: boolean; sequential: number }[];
} {
  const machine = new DepthEvaluator(depth, `superlinear-l${depth}`);
  const byRegime = emptyRegimes();
  let base = machine.setupBase;
  let verification = machine.setupVerification;
  let coordination = machine.setupCoordination;
  let critical = machine.setupCritical;
  let verified = 0;
  let probes = 0;
  const rows: { verified: boolean; probeRejected: boolean; sequential: number }[] = [];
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
    rows.push({
      verified: result.verifiedSuccess,
      probeRejected: result.probeRejected,
      sequential: result.sequentialOperations,
    });
  }
  const sequential = base + verification + coordination;
  return {
    arm: {
      name: `Fixed Level ${depth}`,
      depth,
      cells: depth === 1 ? 1 : 4,
      base_operations: base,
      verification_operations: verification,
      coordination_operations: coordination,
      sequential_total_operations: sequential,
      modeled_parallel_critical_path_operations: critical,
      verified_useful_outcomes: verified,
      tasks: tasks.length,
      probes_rejected: probes,
      verified_useful_outcomes_per_1000_sequential_operations: perThousand(verified, sequential),
      by_regime: byRegime,
    },
    rows,
  };
}

export function preregistrationBody(): Record<string, unknown> {
  return {
    format: "superlinear-leverage-v1-prereg",
    locked_before_results: true,
    results_forbidden_in_this_file: true,
    fresh_seeds: [...FRESH_SEEDS],
    seed_note: "Fresh seeds have no prior occurrence in fixtures/ or scripts/. Reserved seeds and every seed already used by a committed tetrahedral or silicon suite are excluded. That exclusion list stays in the experiment module so this file does not copy those seeds back into fixtures/.",
    comparison: "Fixed Level 1 versus Fixed Level 2 on one fresh multi-regime suite.",
    evaluator: "DepthEvaluator from the committed tetrahedral regime runner. It counts base, verification, and coordination operations. The regime label and expectedBeneficialDepth are not inputs to the evaluator.",
    suite_rule: "Each published clean epsilon and each published coupled pattern is included CLEAN_COPIES and COUPLED_COPIES times per fresh seed. Both copy counts are 1. The Adaptive v3 balancing repeats are not used. One hierarchical pattern is included per seed. The pattern index is the seed's position in fresh_seeds, so the three seeds use hierarchical patterns 0, 1, and 2. Pattern 3 is not used.",
    clean_copies: CLEAN_COPIES,
    coupled_copies: COUPLED_COPIES,
    clean_epsilons: [...CLEAN_EPSILONS],
    coupled_patterns: COUPLED_PATTERNS.map((pattern) => ({ majority: pattern.majority, outlier: { x: pattern.outlier.x, y: pattern.outlier.y } })),
    hierarchical_patterns: HIERARCHICAL_PATTERNS.slice(0, FRESH_SEEDS.length).map((pattern) => pattern.map((group) => ({ majority: group.majority, outlier: { x: group.outlier.x, y: group.outlier.y } }))),
    prototypes: {
      "event-driven": { x: PROTOTYPES["event-driven"].x, y: PROTOTYPES["event-driven"].y },
      "n4-full-scan": { x: PROTOTYPES["n4-full-scan"].x, y: PROTOTYPES["n4-full-scan"].y },
      hybrid: { x: PROTOTYPES.hybrid.x, y: PROTOTYPES.hybrid.y },
    },
    success_condition: "MET requires every condition. Sequential operations are base plus verification plus coordination. The resource ratio, Level 2 sequential operations divided by Level 1 sequential operations, is at most 2.0. The verified-outcome ratio, Level 2 verified useful outcomes divided by Level 1 verified useful outcomes, is greater than 2.0. The efficiency gain, Level 2 verified outcomes per sequential operation divided by Level 1 verified outcomes per sequential operation, is at least 1.5. Every unverified probe is rejected and none is committed. Every task verified at Level 1 is verified at Level 2. If a verified-outcome denominator is zero, the verdict is INSUFFICIENT_EVIDENCE. Otherwise a missed condition is NOT MET. Hardware-simulation microseconds are not in these ratios.",
    thresholds: {
      resource_ratio_max: RESOURCE_RATIO_MAX,
      verified_outcome_ratio_greater_than: OUTCOME_RATIO_GREATER_THAN,
      efficiency_gain_min: EFFICIENCY_GAIN_MIN,
      probe_rejection_required: 1,
      regression_tasks_max: 0,
    },
    boundaries: {
      power: "needs real board",
      physical_validation: "not yet physically validated",
      acquisition_gate: "LOCKED, 0 of 5",
      level_4_writes: false,
      scp_unwired: true,
      contains_phi: false,
      clinical_claims: false,
      silicon_speedup_claimed: false,
      not_a_tpu_challenge: true,
      status: STATUS_LABEL,
    },
  };
}

export function sealedPreregistration(): { text: string; hash: string } {
  return seal(preregistrationBody(), "preregistrationHash");
}

function runExperiment(tasks: readonly SuiteTask[]): SuperlinearExperiment {
  const level1 = runFixed(tasks, 1);
  const level2 = runFixed(tasks, 2);
  if (level1.rows.length !== level2.rows.length) throw new Error("arm lengths differ");
  let regression = 0;
  let unverifiedCommitted = 0;
  const taskRows = tasks.map((task, index) => {
    const before = level1.rows[index]!;
    const after = level2.rows[index]!;
    if (before.verified && !after.verified) regression += 1;
    if (!before.probeRejected) unverifiedCommitted += 1;
    if (!after.probeRejected) unverifiedCommitted += 1;
    return {
      taskId: task.taskId,
      seed: task.seed,
      regime: task.regime,
      level1_verified: before.verified,
      level2_verified: after.verified,
      level1_probe_rejected: before.probeRejected,
      level2_probe_rejected: after.probeRejected,
      level1_sequential_operations: before.sequential,
      level2_sequential_operations: after.sequential,
    };
  });
  const probesOffered = level1.arm.tasks + level2.arm.tasks;
  const probesRejected = level1.arm.probes_rejected + level2.arm.probes_rejected;
  const resourceRatio = level2.arm.sequential_total_operations / level1.arm.sequential_total_operations;
  const outcomeRatio = level1.arm.verified_useful_outcomes === 0
    ? null
    : level2.arm.verified_useful_outcomes / level1.arm.verified_useful_outcomes;
  const per1 = level1.arm.verified_useful_outcomes_per_1000_sequential_operations;
  const per2 = level2.arm.verified_useful_outcomes_per_1000_sequential_operations;
  const efficiencyGain = per1 === null || per2 === null || per1 === 0 ? null : per2 / per1;
  const conditions = {
    resource: resourceRatio <= RESOURCE_RATIO_MAX,
    outcomes: outcomeRatio !== null && outcomeRatio > OUTCOME_RATIO_GREATER_THAN,
    efficiency: efficiencyGain !== null && efficiencyGain >= EFFICIENCY_GAIN_MIN,
    probes: probesOffered > 0 && probesRejected === probesOffered && unverifiedCommitted === 0,
    regression: regression === 0,
  };
  const verdict = outcomeRatio === null || efficiencyGain === null
    ? "INSUFFICIENT_EVIDENCE"
    : conditions.resource && conditions.outcomes && conditions.efficiency && conditions.probes && conditions.regression
      ? "MET"
      : "NOT MET";
  const reason = verdict === "INSUFFICIENT_EVIDENCE"
    ? "A verified-outcome denominator is zero, so the superlinear ratios are not defined."
    : `Resource ratio ${resourceRatio}. Verified-outcome ratio ${outcomeRatio}. Efficiency gain ${efficiencyGain}. Probe rejection ${probesRejected} of ${probesOffered}. Regression tasks ${regression}. Verdict ${verdict}.`;
  return {
    seeds: [...FRESH_SEEDS],
    tasks: tasks.length,
    level_1: level1.arm,
    level_2: level2.arm,
    resource_ratio: resourceRatio,
    verified_outcome_ratio: outcomeRatio,
    verified_per_1000_sequential_level_1: per1,
    verified_per_1000_sequential_level_2: per2,
    efficiency_gain: efficiencyGain,
    probe_rejection_rate: probesOffered === 0 ? 0 : probesRejected / probesOffered,
    probes_offered: probesOffered,
    probes_rejected: probesRejected,
    unverified_probes_committed: unverifiedCommitted,
    regression_tasks: regression,
    conditions,
    verdict,
    reason,
    caveat: "Software operation counts from DepthEvaluator. Not hardware-simulation microseconds. Not economic value. Not a physical chip. Not a challenge to or replacement for Google's TPU. The regime label is post-hoc. The evaluator does not read it.",
    task_rows: taskRows,
  };
}

export function buildSuperlinearFixture(root: string): {
  text: string;
  hash: string;
  preregistrationHash: string;
  fileSha256: string;
} {
  const sealed = sealedPreregistration();
  const committed = readFileSync(join(root, PREREG_PATH), "utf8");
  if (committed !== sealed.text) {
    throw new Error("preregistration file does not match the sealed spec. Refusing to run.");
  }
  const preregistrationHash = sealed.hash;
  if (sha256Text(stableJson(preregistrationBody())) !== preregistrationHash) {
    throw new Error("preregistration hash drifted");
  }
  const experiment = runExperiment(buildSuperlinearSuite());
  const governingRatios: readonly GoverningRatio[] = buildGoverningRatios(root);
  const preregFileSha = sha256Text(committed);
  const body: Record<string, unknown> = {
    format: "superlinear-leverage-v1",
    status: STATUS_LABEL,
    power: "needs real board",
    physical_validation: "not yet physically validated",
    physical_fpga_or_chip_validation_claimed: false,
    physical_allocator: false,
    automatic_charging: false,
    contains_phi: false,
    clinical_claims: false,
    level_4_writes: false,
    silicon_speedup_claimed: false,
    not_a_tpu_challenge: true,
    units_are_not_directly_comparable: true,
    scp_unwired: true,
    acquisition_gate: { condition_count: 5, met_count: 0, status_line: "LOCKED" },
    preregistration_path: PREREG_PATH,
    preregistrationHash,
    preregistration_file_sha256: preregFileSha,
    governing_ratios: governingRatios,
    experiment,
    replay: { command: REPLAY_COMMAND, check: CHECK_COMMAND, fixture: FIXTURE_PATH, preregistration: PREREG_PATH },
    hash_note: "fixture_sha256 is the SHA-256 of the canonical JSON body with that field removed. The file SHA-256 is the SHA-256 of the sealed file and is locked by scripts/check-superlinear-leverage.ts.",
    software_host_timing: { stored: false },
  };
  const sealedFixture = seal(body, "fixture_sha256");
  return {
    text: sealedFixture.text,
    hash: sealedFixture.hash,
    preregistrationHash,
    fileSha256: sha256Text(sealedFixture.text),
  };
}
