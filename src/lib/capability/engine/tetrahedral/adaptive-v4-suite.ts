/**
 * Fresh sequential stream for Adaptive v4.
 * Seeds are new. The beneficial depth is an analysis label on the frozen task.
 * Estimators do not read it.
 */
import type { StrategyId } from "./cell";
import type { ViewPoint } from "./adaptive-v3";
import { observeGroups } from "./adaptive-v3";
import { FRESH_SEEDS as ADAPTIVE_V2_FRESH_SEEDS, PRIOR_SEEDS } from "./adaptive-v2";
import {
  Codebook,
  PROTOTYPES,
  majorityStrategy,
  pooledStrategy,
  referenceStrategy,
  residueStrategy,
} from "./regime-runner";
import {
  CLEAN_EPSILONS,
  COUPLED_PATTERNS,
  HIERARCHICAL_PATTERNS,
  FRESH_SEEDS as ADAPTIVE_V3_FRESH_SEEDS,
  type RegimeName,
} from "./regime-suite";
import { EXCLUDED_SEEDS as SUPERLINEAR_EXCLUDED_SEEDS, FRESH_SEEDS as SUPERLINEAR_FRESH_SEEDS } from "../superlinear-leverage";
import { signatureParts } from "./verified-memory";

export const FRESH_SEEDS = [120011, 120013, 120019, 120023] as const;

export const STREAM_PASSES = 2;

export const CLEAN_COPIES = 2;

export const COUPLED_COPIES = 3;

export const STREAM_ORDER = ["pass", "seed", "clean", "coupled", "hierarchical"] as const;

const LABELS = ["event-driven", "n4-full-scan", "hybrid"] as const;

export type StreamTask = {
  readonly taskId: string;
  readonly pass: number;
  readonly seed: number;
  readonly regime: RegimeName;
  readonly expectedBeneficialDepth: 1 | 2 | 3;
  readonly groups: readonly (readonly ViewPoint[])[];
  readonly reference: StrategyId;
};

function reservedSeeds(): ReadonlySet<number> {
  return new Set<number>([
    ...PRIOR_SEEDS,
    ...ADAPTIVE_V2_FRESH_SEEDS,
    ...ADAPTIVE_V3_FRESH_SEEDS,
    ...SUPERLINEAR_EXCLUDED_SEEDS,
    ...SUPERLINEAR_FRESH_SEEDS,
  ]);
}

function coupledGroup(majority: StrategyId, outlier: ViewPoint): readonly ViewPoint[] {
  const center = PROTOTYPES[majority];
  return [outlier, center, center, center];
}

function assertSeparation(task: StreamTask, book: Codebook): void {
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
    if (pool !== reference || level2 !== reference || level3 !== reference) throw new Error(`${task.taskId} is not solved by every depth`);
  } else if (task.expectedBeneficialDepth === 2) {
    if (!(pool !== reference && level2 === reference && level3 === reference)) {
      throw new Error(`${task.taskId} is not a Level 2 task`);
    }
  } else if (!(pool !== reference && level2 !== reference && level3 === reference)) {
    throw new Error(`${task.taskId} is not a Level 3 task`);
  }
}

function tasksForSeed(seed: number, seedIndex: number, pass: number, book: Codebook): StreamTask[] {
  const tasks: StreamTask[] = [];
  let local = 0;
  for (let copy = 0; copy < CLEAN_COPIES; copy += 1) {
    for (const label of LABELS) {
      for (const epsilon of CLEAN_EPSILONS) {
        const proto = PROTOTYPES[label];
        const view = { x: proto.x + epsilon, y: proto.y - epsilon * 0.5 };
        const groups = [[view]];
        const task: StreamTask = {
          taskId: `v4-${seed}-p${pass}-clean-${local}`,
          pass,
          seed,
          regime: "level1-beneficial",
          expectedBeneficialDepth: 1,
          groups,
          reference: referenceStrategy(groups, (item) => book.classify(item)),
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
      const task: StreamTask = {
        taskId: `v4-${seed}-p${pass}-coupled-${local}`,
        pass,
        seed,
        regime: "level2-beneficial",
        expectedBeneficialDepth: 2,
        groups,
        reference: referenceStrategy(groups, (item) => book.classify(item)),
      };
      assertSeparation(task, book);
      tasks.push(task);
      local += 1;
    }
  }
  const pattern = HIERARCHICAL_PATTERNS[seedIndex % HIERARCHICAL_PATTERNS.length];
  if (!pattern) throw new Error("missing hierarchical pattern");
  const groups = pattern.map((group) => coupledGroup(group.majority, group.outlier));
  const task: StreamTask = {
    taskId: `v4-${seed}-p${pass}-hierarchical-${local}`,
    pass,
    seed,
    regime: "level3-beneficial",
    expectedBeneficialDepth: 3,
    groups,
    reference: referenceStrategy(groups, (item) => book.classify(item)),
  };
  assertSeparation(task, book);
  tasks.push(task);
  return tasks;
}

export function buildStream(book = new Codebook("adaptive-v4-suite")): readonly StreamTask[] {
  const reserved = reservedSeeds();
  if (new Set(FRESH_SEEDS).size !== FRESH_SEEDS.length) throw new Error("fresh seeds are not unique");
  for (const seed of FRESH_SEEDS) {
    if (reserved.has(seed)) throw new Error(`seed ${seed} is reserved`);
  }
  const tasks: StreamTask[] = [];
  for (let pass = 0; pass < STREAM_PASSES; pass += 1) {
    FRESH_SEEDS.forEach((seed, seedIndex) => {
      tasks.push(...tasksForSeed(seed, seedIndex, pass, book));
    });
  }
  const seen = new Map<string, StrategyId>();
  for (const task of tasks) {
    const key = signatureParts(task.groups, observeGroups(task.groups, 1)).join(",");
    const prior = seen.get(key);
    if (prior !== undefined && prior !== task.reference) throw new Error(`observable signature maps to two references at ${task.taskId}`);
    seen.set(key, task.reference);
  }
  if (seen.size === 0 || seen.size >= tasks.length) throw new Error("the stream does not repeat an observable signature");
  return tasks;
}
