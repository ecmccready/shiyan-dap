/**
 * Causal verified memory for Adaptive v4.
 * A record is written only after a task has a verified outcome and has rejected
 * its unverified probe. Retrieval sees only records already stored.
 * The module does not read a beneficial-depth label, and it does not write Level 4.
 */
import type { AdaptiveDepth } from "./adaptive";
import { STRATEGY_ORDER, TetrahedralCell, type StrategyId, type TaskInput, type Weights } from "./cell";
import { OpCounter } from "./geometry";
import {
  DepthEvaluator,
  argmaxStrategy,
  majorityStrategy,
  residueStrategy,
} from "./regime-runner";
import type { ViewPoint } from "./adaptive-v3";

export const SIGNATURE_SCALE = 1_000_000;

export const MEMORY_CONTRACT =
  "Arm D keeps a causal store. On task t it may read only records written after tasks 0 through t-1. A record holds the observable feature signature, the verified weights, the verified depth, and the verified residual (local votes and the prediction those votes produced). It does not hold a beneficial-depth label, a future task, or a probe. An unverified probe is never written. The signature is the group count, each group length, each view coordinate quantized by Math.round(value * 1000000), and the four observable features complexity, uncertainty, expectedValue, and availableResources quantized the same way. Retrieve costs one operation per signature component, one index probe, and, when a record is present, one key comparison. Store costs one operation per signature component, one per weight component, one per local vote, one for the predicted strategy, one for the depth, one for the reusable flag, and one index insert. A store is refused at cost zero unless the task verified and the unverified probe was rejected. A second store of a signature already present costs one index probe and does not write another record. On a hit, the key, the stored depth, and the reusable flag are always compared. Those comparisons are memoryVerify operations. When the stored depth equals the depth just selected from the current observable features and the record is reusable, every live weight component is compared and the task is classified on the warm cells. Local votes and the prediction are then compared with the stored residual. A comparison loop does not return at the first mismatch. The coordination exchange is skipped only when the weights and the residual match, the evidence gate verifies, and the depth rule holds. Otherwise the task runs full Adaptive v3, and any local work already performed stays in the total. A weight match with a different local residual means the local classifier does not reproduce Adaptive v3, and the run stops rather than recording that miss as a measured fallback. Sequential total operations are base + verification + coordination + memoryStore + memoryRetrieve + memoryVerify.";

export type ExperienceRecord = {
  readonly key: string;
  readonly parts: readonly number[];
  readonly depth: AdaptiveDepth;
  readonly weights: readonly Weights[];
  readonly votes: readonly StrategyId[];
  readonly predicted: StrategyId;
  readonly reusable: boolean;
};

export type MemoryChannel = "store" | "retrieve" | "verify";

export class MemoryOps {
  store = 0;
  retrieve = 0;
  verify = 0;

  add(channel: MemoryChannel, n: number): void {
    if (!Number.isInteger(n) || n < 0) throw new Error("memory operation count must be a non-negative integer");
    this[channel] += n;
  }

  get total(): number {
    return this.store + this.retrieve + this.verify;
  }
}

function quantize(value: number): number {
  if (!Number.isFinite(value)) throw new Error("a signature feature must be finite");
  return Math.round(value * SIGNATURE_SCALE);
}

export function signatureParts(
  groups: readonly (readonly ViewPoint[])[],
  problem: { readonly complexity: number; readonly uncertainty: number; readonly expectedValue: number; readonly availableResources: number },
): readonly number[] {
  const parts: number[] = [groups.length];
  for (const group of groups) {
    parts.push(group.length);
    for (const view of group) parts.push(quantize(view.x), quantize(view.y));
  }
  parts.push(quantize(problem.complexity), quantize(problem.uncertainty), quantize(problem.expectedValue), quantize(problem.availableResources));
  return parts;
}

function assertParts(parts: readonly number[]): void {
  if (parts.length === 0 || parts.some((part) => !Number.isInteger(part))) throw new Error("signature components must be integers");
}

function signatureKey(parts: readonly number[]): string {
  return parts.join(",");
}

function cloneWeights(weights: Weights): Weights {
  return {
    "event-driven": [weights["event-driven"][0], weights["event-driven"][1], weights["event-driven"][2]],
    "n4-full-scan": [weights["n4-full-scan"][0], weights["n4-full-scan"][1], weights["n4-full-scan"][2]],
    hybrid: [weights.hybrid[0], weights.hybrid[1], weights.hybrid[2]],
  };
}

function sameWeights(live: readonly Weights[], stored: readonly Weights[], ops: MemoryOps): boolean {
  ops.add("verify", 1);
  if (live.length !== stored.length) return false;
  let match = true;
  for (let index = 0; index < stored.length; index += 1) {
    const left = live[index];
    const right = stored[index];
    if (!left || !right) {
      match = false;
      continue;
    }
    for (const id of STRATEGY_ORDER) {
      const a = left[id];
      const b = right[id];
      for (let k = 0; k < 3; k += 1) {
        ops.add("verify", 1);
        if (a[k] !== b[k]) match = false;
      }
    }
  }
  return match;
}

function sameVotes(live: readonly StrategyId[], stored: readonly StrategyId[], predicted: StrategyId, storedPredicted: StrategyId, ops: MemoryOps): boolean {
  ops.add("verify", 1);
  let match = live.length === stored.length;
  const width = Math.max(live.length, stored.length);
  for (let index = 0; index < width; index += 1) {
    ops.add("verify", 1);
    if (live[index] !== stored[index]) match = false;
  }
  ops.add("verify", 1);
  if (predicted !== storedPredicted) match = false;
  return match;
}

export class VerifiedMemory {
  private readonly records = new Map<string, ExperienceRecord>();

  get size(): number {
    return this.records.size;
  }

  retrieve(parts: readonly number[]): { readonly record: ExperienceRecord | null; readonly operations: number } {
    assertParts(parts);
    const ops = new MemoryOps();
    const key = signatureKey(parts);
    ops.add("retrieve", parts.length);
    ops.add("retrieve", 1);
    const record = this.records.get(key) ?? null;
    if (record) {
      ops.add("retrieve", 1);
      if (record.key !== key) throw new Error("memory index returned a different signature");
    }
    return { record, operations: ops.retrieve };
  }

  store(input: {
    readonly parts: readonly number[];
    readonly depth: AdaptiveDepth;
    readonly weights: readonly Weights[];
    readonly votes: readonly StrategyId[];
    readonly predicted: StrategyId;
    readonly reusable: boolean;
    readonly verifiedSuccess: boolean;
    readonly probeRejected: boolean;
  }): { readonly stored: boolean; readonly reason: "stored" | "unverified" | "probe" | "duplicate"; readonly operations: number } {
    if (input.verifiedSuccess !== true) return { stored: false, reason: "unverified", operations: 0 };
    if (input.probeRejected !== true) return { stored: false, reason: "probe", operations: 0 };
    assertParts(input.parts);
    if (input.weights.length === 0 || input.votes.length === 0) throw new Error("a verified record needs weights and votes");
    const key = signatureKey(input.parts);
    if (this.records.has(key)) return { stored: false, reason: "duplicate", operations: 1 };
    const ops = new MemoryOps();
    ops.add("store", input.parts.length);
    ops.add("store", input.weights.length * STRATEGY_ORDER.length * 3);
    ops.add("store", input.votes.length);
    ops.add("store", 1);
    ops.add("store", 1);
    ops.add("store", 1);
    ops.add("store", 1);
    this.records.set(key, {
      key,
      parts: [...input.parts],
      depth: input.depth,
      weights: input.weights.map((weights) => cloneWeights(weights)),
      votes: [...input.votes],
      predicted: input.predicted,
      reusable: input.reusable,
    });
    return { stored: true, reason: "stored", operations: ops.store };
  }
}

export function screenHit(
  record: ExperienceRecord,
  parts: readonly number[],
  depth: AdaptiveDepth,
): { readonly proceed: boolean; readonly operations: number } {
  const ops = new MemoryOps();
  const key = signatureKey(parts);
  ops.add("verify", 1);
  if (record.key !== key) throw new Error("retrieved record does not match the observable signature");
  ops.add("verify", 1);
  const depthMatch = record.depth === depth;
  ops.add("verify", 1);
  const reusableMatch = record.reusable === true;
  return { proceed: depthMatch && reusableMatch, operations: ops.verify };
}

export function matchWeights(record: ExperienceRecord, weights: readonly Weights[]): { readonly match: boolean; readonly operations: number } {
  const ops = new MemoryOps();
  return { match: sameWeights(weights, record.weights, ops), operations: ops.verify };
}

export function matchResidual(
  record: ExperienceRecord,
  votes: readonly StrategyId[],
  predicted: StrategyId,
): { readonly match: boolean; readonly operations: number } {
  const ops = new MemoryOps();
  return { match: sameVotes(votes, record.votes, predicted, record.predicted, ops), operations: ops.verify };
}

export function verifyExperience(
  record: ExperienceRecord,
  live: { readonly parts: readonly number[]; readonly depth: AdaptiveDepth; readonly reusable: boolean; readonly weights: readonly Weights[]; readonly votes: readonly StrategyId[]; readonly predicted: StrategyId },
): { readonly match: boolean; readonly operations: number; readonly weightsMatch: boolean; readonly residualMatch: boolean } {
  const ops = new MemoryOps();
  const key = signatureKey(live.parts);
  ops.add("verify", 1);
  const keyMatch = record.key === key;
  ops.add("verify", 1);
  const depthMatch = record.depth === live.depth;
  ops.add("verify", 1);
  const reusableMatch = record.reusable === live.reusable;
  const weightsMatch = sameWeights(live.weights, record.weights, ops);
  const residualMatch = sameVotes(live.votes, record.votes, live.predicted, record.predicted, ops);
  return {
    match: keyMatch && depthMatch && reusableMatch && weightsMatch && residualMatch,
    operations: ops.verify,
    weightsMatch,
    residualMatch,
  };
}

const SLOTS = [0, 1, 2, 3] as const;

function viewTask(view: ViewPoint, seed: number): TaskInput {
  const measure = { cycles: 0, wall_us: 0, wall_us_6: 0, bit_exact: true };
  return {
    workload: "multiscale",
    workload_label: "Multiscale tetrahedral view",
    seed,
    addr_w: 8,
    fraction: view.x,
    frames: view.y * 8,
    D: 256,
    events: 1,
    predicted_strategy: "event-driven",
    measured_best: "event-driven",
    selected_wall_us: 0,
    selected_wall_us_6: 0,
    selected_cycles: 0,
    selected_bit_exact: true,
    strategies: { "event-driven": measure, "n4-full-scan": measure, hybrid: measure },
  };
}

function level2Views(groups: readonly (readonly ViewPoint[])[]): readonly [ViewPoint, ViewPoint, ViewPoint, ViewPoint] {
  const first = groups[0];
  if (!first || first.length === 0) throw new Error("a task needs a view");
  if (first.length >= 4) return [first[0]!, first[1]!, first[2]!, first[3]!];
  const only = first[0]!;
  return [only, only, only, only];
}

function level3Views(
  groups: readonly (readonly ViewPoint[])[],
): readonly (readonly [ViewPoint, ViewPoint, ViewPoint, ViewPoint])[] {
  if (groups.length >= 4 && groups.every((group) => group.length >= 4)) {
    return groups.slice(0, 4).map((group) => [group[0]!, group[1]!, group[2]!, group[3]!] as const);
  }
  const tetra = level2Views(groups);
  return [tetra, tetra, tetra, tetra];
}

function capture(cell: TetrahedralCell): { base: number; verification: number } {
  return { base: cell.countedOperations.base, verification: cell.countedOperations.verification };
}

export type LocalRun = {
  readonly votes: readonly StrategyId[];
  readonly predicted: StrategyId;
  readonly verified: boolean;
  readonly probeRejected: boolean;
  readonly gateErrors: number;
  readonly verifiedSuccess: boolean;
  readonly disagreement: boolean;
  readonly baseOperations: number;
  readonly verificationOperations: number;
  readonly criticalPathOperations: number;
};

function gateFinish(cell: TetrahedralCell, predicted: StrategyId, reference: StrategyId): {
  verified: boolean;
  probeRejected: boolean;
  gateErrors: number;
  verifiedSuccess: boolean;
} {
  const verified = predicted === reference;
  const commit = cell.commit(
    { strategy: predicted, kind: "task" },
    { verified, strategy: predicted, source: "multiscale consensus compared with the task reference" },
  );
  const probe = cell.commit(
    { strategy: predicted, kind: "probe" },
    { verified: false, strategy: predicted, source: "explicit unverified probe" },
  );
  const probeRejected = probe.committed === false && probe.reason === "unverified";
  let gateErrors = 0;
  if (commit.committed !== verified) gateErrors += 1;
  if (commit.committed && commit.strategy !== predicted) gateErrors += 1;
  if (!probeRejected) gateErrors += 1;
  return {
    verified,
    probeRejected,
    gateErrors,
    verifiedSuccess: verified && commit.committed === true && commit.strategy === reference && probeRejected && gateErrors === 0,
  };
}

function classifyCell(cell: TetrahedralCell, view: ViewPoint, seed: number): StrategyId {
  const row = cell.runPass([viewTask(view, seed)], false).rows[0];
  if (!row) throw new Error("missing view row");
  return argmaxStrategy(row.central.compute.scores);
}

/**
 * Classify at the selected depth and run the evidence gate, without the
 * coordination exchange. The caller has already matched the verified weights.
 */
export function runLocalDepth(machine: DepthEvaluator, groups: readonly (readonly ViewPoint[])[], seed: number, reference: StrategyId): LocalRun {
  if (machine.depth === 1) return runLocalLevel1(machine, groups.flat(), seed, reference);
  if (machine.depth === 2) return runLocalLevel2(machine, level2Views(groups), seed, reference);
  return runLocalLevel3(machine, level3Views(groups), seed, reference);
}

function runLocalLevel1(machine: DepthEvaluator, views: readonly ViewPoint[], seed: number, reference: StrategyId): LocalRun {
  const cell = machine.cells[0];
  if (!cell) throw new Error("missing level 1 cell");
  const mark = capture(cell);
  const ops = new OpCounter();
  const acc = { "event-driven": 0, "n4-full-scan": 0, hybrid: 0 } as Record<StrategyId, number>;
  const votes: StrategyId[] = [];
  for (const view of views) {
    const row = cell.runPass([viewTask(view, seed)], false).rows[0];
    if (!row) throw new Error("missing view row");
    const scores = row.central.compute.scores;
    votes.push(argmaxStrategy(scores));
    for (const id of STRATEGY_ORDER) {
      ops.add(1);
      acc[id] += scores[id];
    }
  }
  const predicted = argmaxStrategy(acc);
  ops.add(STRATEGY_ORDER.length - 1);
  const gate = gateFinish(cell, predicted, reference);
  const base = cell.countedOperations.base - mark.base + ops.base;
  const verification = cell.countedOperations.verification - mark.verification;
  return {
    votes,
    predicted,
    ...gate,
    disagreement: votes.some((vote) => vote !== votes[0]),
    baseOperations: base,
    verificationOperations: verification,
    criticalPathOperations: base + verification,
  };
}

function runLocalLevel2(
  machine: DepthEvaluator,
  views: readonly [ViewPoint, ViewPoint, ViewPoint, ViewPoint],
  seed: number,
  reference: StrategyId,
): LocalRun {
  const marks = machine.cells.map((cell) => capture(cell));
  const votes = SLOTS.map((slot) => classifyCell(machine.cells[slot]!, views[slot]!, seed));
  const predicted = majorityStrategy(votes);
  const gate = gateFinish(machine.cells[0]!, predicted, reference);
  return collectLocal(machine, votes, predicted, gate, marks, votes.some((vote) => vote !== votes[0]));
}

function runLocalLevel3(
  machine: DepthEvaluator,
  groups: readonly (readonly [ViewPoint, ViewPoint, ViewPoint, ViewPoint])[],
  seed: number,
  reference: StrategyId,
): LocalRun {
  const marks = machine.cells.map((cell) => capture(cell));
  const votes: StrategyId[] = [];
  const subs: StrategyId[] = [];
  for (const cluster of SLOTS) {
    const clusterVotes = SLOTS.map((slot) => classifyCell(machine.cells[cluster * 4 + slot]!, groups[cluster]![slot]!, seed));
    votes.push(...clusterVotes);
    subs.push(majorityStrategy(clusterVotes));
  }
  const predicted = residueStrategy(subs);
  const gate = gateFinish(machine.cells[0]!, predicted, reference);
  return collectLocal(machine, votes, predicted, gate, marks, subs.some((vote) => vote !== subs[0]));
}

function collectLocal(
  machine: DepthEvaluator,
  votes: readonly StrategyId[],
  predicted: StrategyId,
  gate: ReturnType<typeof gateFinish>,
  marks: readonly { base: number; verification: number }[],
  disagreement: boolean,
): LocalRun {
  let base = 0;
  let verification = 0;
  let critical = 0;
  for (let index = 0; index < machine.cells.length; index += 1) {
    const cell = machine.cells[index]!;
    const mark = marks[index]!;
    const cellBase = cell.countedOperations.base - mark.base;
    const cellVerification = cell.countedOperations.verification - mark.verification;
    base += cellBase;
    verification += cellVerification;
    critical = Math.max(critical, cellBase + cellVerification);
  }
  return {
    votes,
    predicted,
    ...gate,
    disagreement,
    baseOperations: base,
    verificationOperations: verification,
    criticalPathOperations: critical,
  };
}

export function liveWeights(machine: DepthEvaluator): readonly Weights[] {
  return machine.cells.map((cell) => cell.readWeights());
}

export function demonstrateMemoryContract(): {
  readonly unverified_store_rejected: boolean;
  readonly probe_store_rejected: boolean;
  readonly duplicate_store_rejected: boolean;
  readonly future_record_invisible: boolean;
  readonly tampered_residual_rejected: boolean;
  readonly tampered_weights_rejected: boolean;
} {
  const memory = new VerifiedMemory();
  const parts = [1, 1, 120000, 120000, 0, 0, 62500, 1000000];
  const weights: Weights[] = [{
    "event-driven": [1, 0, 0],
    "n4-full-scan": [0, 1, 0],
    hybrid: [0, 0, 1],
  }];
  const votes: StrategyId[] = ["event-driven"];
  const unverified = memory.store({
    parts, depth: 1, weights, votes, predicted: "event-driven", reusable: true, verifiedSuccess: false, probeRejected: true,
  });
  const probe = memory.store({
    parts, depth: 1, weights, votes, predicted: "event-driven", reusable: true, verifiedSuccess: true, probeRejected: false,
  });
  const before = memory.retrieve(parts);
  const other = memory.retrieve([1, 1, 880000, 120000, 0, 0, 62500, 1000000]);
  const stored = memory.store({
    parts, depth: 1, weights, votes, predicted: "event-driven", reusable: true, verifiedSuccess: true, probeRejected: true,
  });
  const after = memory.retrieve(parts);
  const duplicate = memory.store({
    parts, depth: 1, weights, votes, predicted: "event-driven", reusable: true, verifiedSuccess: true, probeRejected: true,
  });
  const isolated = new VerifiedMemory().retrieve(parts);
  const record = after.record;
  if (!record) throw new Error("demonstration record missing");
  const tamperedVotes = verifyExperience(record, {
    parts, depth: 1, reusable: true, weights, votes: ["hybrid"], predicted: "hybrid",
  });
  const tamperedWeights = verifyExperience(record, {
    parts,
    depth: 1,
    reusable: true,
    weights: [{ "event-driven": [0, 0, 0], "n4-full-scan": [0, 1, 0], hybrid: [0, 0, 1] }],
    votes,
    predicted: "event-driven",
  });
  return {
    unverified_store_rejected: unverified.stored === false && unverified.reason === "unverified" && unverified.operations === 0 && memory.size === 1,
    probe_store_rejected: probe.stored === false && probe.reason === "probe" && probe.operations === 0,
    duplicate_store_rejected: stored.stored === true && duplicate.stored === false && duplicate.reason === "duplicate" && duplicate.operations === 1 && memory.size === 1,
    future_record_invisible: before.record === null && other.record === null && isolated.record === null && after.record !== null,
    tampered_residual_rejected: tamperedVotes.match === false && tamperedVotes.residualMatch === false,
    tampered_weights_rejected: tamperedWeights.match === false && tamperedWeights.weightsMatch === false,
  };
}
