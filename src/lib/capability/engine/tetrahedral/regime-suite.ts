/**
 * Frozen multi-regime suite. The beneficial depth is an analysis label.
 * Estimators do not read it. A task is kept only when the flat score sum,
 * the 4-cell majority, and the 16-cell residue actually separate as labeled.
 */
import type { StrategyId } from "./cell";
import type { ViewPoint } from "./adaptive-v3";
import {
  Codebook,
  PROTOTYPES,
  majorityStrategy,
  pooledStrategy,
  referenceStrategy,
  residueStrategy,
} from "./regime-runner";

export const FRESH_SEEDS = [4547, 4583, 4597, 4637] as const;

export const CLEAN_EPSILONS = [0, 0.01, -0.01, 0.015] as const;

export const COUPLED_PATTERNS = [
  { majority: "event-driven", outlier: { x: -2, y: 4 } },
  { majority: "event-driven", outlier: { x: -2, y: 5 } },
  { majority: "event-driven", outlier: { x: -1, y: 3 } },
  { majority: "n4-full-scan", outlier: { x: -2, y: -2 } },
  { majority: "n4-full-scan", outlier: { x: -2, y: -1 } },
  { majority: "n4-full-scan", outlier: { x: -2, y: 0.12 } },
  { majority: "hybrid", outlier: { x: -2, y: -2 } },
  { majority: "hybrid", outlier: { x: -1, y: -2 } },
] as const satisfies readonly { majority: StrategyId; outlier: ViewPoint }[];

export const HIERARCHICAL_PATTERNS = [
  [
    { majority: "event-driven", outlier: { x: -2, y: 4 } },
    { majority: "event-driven", outlier: { x: -2, y: 5 } },
    { majority: "event-driven", outlier: { x: -1, y: 3 } },
    { majority: "n4-full-scan", outlier: { x: -2, y: -2 } },
  ],
  [
    { majority: "event-driven", outlier: { x: -2, y: 4 } },
    { majority: "event-driven", outlier: { x: -2, y: 4 } },
    { majority: "event-driven", outlier: { x: -2, y: 4 } },
    { majority: "hybrid", outlier: { x: -2, y: -2 } },
  ],
  [
    { majority: "n4-full-scan", outlier: { x: -2, y: -2 } },
    { majority: "event-driven", outlier: { x: -2, y: 4 } },
    { majority: "event-driven", outlier: { x: -2, y: 5 } },
    { majority: "n4-full-scan", outlier: { x: -2, y: -1 } },
  ],
  [
    { majority: "n4-full-scan", outlier: { x: -2, y: -2 } },
    { majority: "event-driven", outlier: { x: -2, y: 4 } },
    { majority: "hybrid", outlier: { x: -2, y: -2 } },
    { majority: "hybrid", outlier: { x: -1, y: -2 } },
  ],
] as const satisfies readonly (readonly { majority: StrategyId; outlier: ViewPoint }[])[];

export type RegimeName = "level1-beneficial" | "level2-beneficial" | "level3-beneficial";

export type SuiteTask = {
  readonly taskId: string;
  readonly seed: number;
  readonly regime: RegimeName;
  readonly expectedBeneficialDepth: 1 | 2 | 3;
  readonly groups: readonly (readonly ViewPoint[])[];
  readonly reference: StrategyId;
};

function coupledGroup(majority: StrategyId, outlier: ViewPoint): readonly ViewPoint[] {
  const center = PROTOTYPES[majority];
  return [outlier, center, center, center];
}

function assertSeparation(task: SuiteTask, book: Codebook): void {
  const flat = task.groups.flat();
  const pool = pooledStrategy(flat.map((view) => book.scores(view)));
  const first = task.groups[0] ?? [];
  const level2Votes = (first.length >= 4 ? first.slice(0, 4) : [first[0]!, first[0]!, first[0]!, first[0]!]).map((view) => book.classify(view));
  const level2 = majorityStrategy(level2Votes);
  let level3: StrategyId;
  if (task.groups.length >= 4 && task.groups.every((group) => group.length >= 4)) {
    level3 = residueStrategy(task.groups.slice(0, 4).map((group) => majorityStrategy(group.slice(0, 4).map((view) => book.classify(view)))));
  } else {
    level3 = residueStrategy([level2, level2, level2, level2]);
  }
  const reference = referenceStrategy(task.groups, (view) => book.classify(view));
  if (reference !== task.reference) throw new Error(`${task.taskId} reference drifted`);
  if (task.expectedBeneficialDepth === 1) {
    if (pool !== reference || level2 !== reference || level3 !== reference) {
      throw new Error(`${task.taskId} is not solved by every depth`);
    }
  } else if (task.expectedBeneficialDepth === 2) {
    if (!(pool !== reference && level2 === reference && level3 === reference)) {
      throw new Error(`${task.taskId} is not a Level 2 task (pool ${pool}, majority ${level2}, residue ${level3}, reference ${reference})`);
    }
  } else if (!(pool !== reference && level2 !== reference && level3 === reference)) {
    throw new Error(`${task.taskId} is not a Level 3 task (pool ${pool}, majority ${level2}, residue ${level3}, reference ${reference})`);
  }
}

export function buildSuite(book = new Codebook("oracle")): readonly SuiteTask[] {
  const tasks: SuiteTask[] = [];
  for (const seed of FRESH_SEEDS) {
    const seedNumber: number = seed;
    if (seedNumber === 9 || seedNumber === 13) throw new Error("reserved seed");
    let local = 0;
    for (let copy = 0; copy < 2; copy += 1) {
      for (const label of ["event-driven", "n4-full-scan", "hybrid"] as const) {
        for (const epsilon of CLEAN_EPSILONS) {
          const proto = PROTOTYPES[label];
          const view = { x: proto.x + epsilon, y: proto.y - epsilon * 0.5 };
          const groups = [[view]];
          const reference = referenceStrategy(groups, (item) => book.classify(item));
          const task: SuiteTask = {
            taskId: `v3-${seed}-clean-${local}`,
            seed,
            regime: "level1-beneficial",
            expectedBeneficialDepth: 1,
            groups,
            reference,
          };
          assertSeparation(task, book);
          tasks.push(task);
          local += 1;
        }
      }
    }
    for (let copy = 0; copy < 3; copy += 1) {
      for (const pattern of COUPLED_PATTERNS) {
        const groups = [coupledGroup(pattern.majority, pattern.outlier)];
        const reference = referenceStrategy(groups, (item) => book.classify(item));
        const task: SuiteTask = {
          taskId: `v3-${seed}-coupled-${local}`,
          seed,
          regime: "level2-beneficial",
          expectedBeneficialDepth: 2,
          groups,
          reference,
        };
        assertSeparation(task, book);
        tasks.push(task);
        local += 1;
      }
    }
    const pattern = HIERARCHICAL_PATTERNS[FRESH_SEEDS.indexOf(seed)]!;
    const groups = pattern.map((group) => coupledGroup(group.majority, group.outlier));
    const reference = referenceStrategy(groups, (item) => book.classify(item));
    const task: SuiteTask = {
      taskId: `v3-${seed}-hierarchical-${local}`,
      seed,
      regime: "level3-beneficial",
      expectedBeneficialDepth: 3,
      groups,
      reference,
    };
    assertSeparation(task, book);
    tasks.push(task);
  }
  return tasks;
}
