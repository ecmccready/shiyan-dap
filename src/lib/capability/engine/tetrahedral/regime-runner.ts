/**
 * Multi-regime tetrahedral estimators.
 * Level 1 commits the argmax of summed linear scores.
 * Level 2 commits the neighbor-verified majority of one tetrahedron.
 * Level 3 commits the mod-3 residue of four Level-2 majorities and coordinates
 * those votes with the Level 3.1 hub star. Weight snapshots that already match
 * are not sent. The evidence check still runs, and an unverified probe is rejected.
 * Read-only with respect to the Level 4 plant. Prior level modules are not modified.
 */
import {
  STRATEGY_ORDER,
  TetrahedralCell,
  type StrategyId,
  type TaskInput,
  type Weights,
} from "./cell";
import { TetrahedralCluster, type Slot } from "./cluster";
import { PAIR_DOT_TARGET, TOLERANCE, OpCounter } from "./geometry";
import { TetrahedralLevel3Cluster } from "./level3";
import type { ViewPoint } from "./adaptive-v3";

const SLOTS: readonly Slot[] = [0, 1, 2, 3];

export const PROTOTYPES: Record<StrategyId, ViewPoint> = {
  "event-driven": { x: 0.12, y: 0.12 },
  "n4-full-scan": { x: 0.88, y: 0.12 },
  hybrid: { x: 0.5, y: 0.88 },
};

/** Six supervised codebook steps. Shorter repeats do not separate the prototypes. */
export const CALIBRATION_LABELS = [
  "n4-full-scan",
  "event-driven",
  "event-driven",
  "hybrid",
  "n4-full-scan",
  "event-driven",
] as const satisfies readonly StrategyId[];

export const WIRING_RULE =
  "Level 1 reads every view with one cell and commits the argmax of the summed linear scores. Level 2 wires four cells to the first tetrahedron, or broadcasts the only view when the task has a single sensor, exchanges votes on every directed edge, and commits the majority. Level 3 wires four tetrahedra when the task has four groups and otherwise replicates the Level 2 tetrahedron across the four clusters. Each cluster reduces its votes on a hub star. The outer hub reduces the four majorities to their sum modulo 3. A single clean view is unchanged by majority and by four identical copies modulo 3. A coupled tetrahedron is unchanged when it is replicated four times, because 4k modulo 3 equals k. Conflicting subproblem majorities are not.";

export type DepthRun = {
  readonly predicted: StrategyId;
  readonly verified: boolean;
  readonly probeRejected: boolean;
  readonly disagreement: boolean;
  readonly gateErrors: number;
  readonly verifiedSuccess: boolean;
  readonly baseOperations: number;
  readonly verificationOperations: number;
  readonly coordinationOperations: number;
  readonly sequentialOperations: number;
  readonly criticalPathOperations: number;
  readonly votes: readonly StrategyId[];
};

type Scores = Record<StrategyId, number>;

function viewTask(view: ViewPoint, label: StrategyId, seed: number): TaskInput {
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
    predicted_strategy: label,
    measured_best: label,
    selected_wall_us: 0,
    selected_wall_us_6: 0,
    selected_cycles: 0,
    selected_bit_exact: true,
    strategies: { "event-driven": measure, "n4-full-scan": measure, hybrid: measure },
  };
}

function zeroScores(): Scores {
  return { "event-driven": 0, "n4-full-scan": 0, hybrid: 0 };
}

export function argmaxStrategy(scores: Scores): StrategyId {
  let best: StrategyId = STRATEGY_ORDER[0];
  for (const id of STRATEGY_ORDER) if (scores[id] > scores[best]) best = id;
  return best;
}

export function majorityStrategy(votes: readonly StrategyId[]): StrategyId {
  const counts: Record<StrategyId, number> = { "event-driven": 0, "n4-full-scan": 0, hybrid: 0 };
  for (const vote of votes) counts[vote] += 1;
  let best: StrategyId = STRATEGY_ORDER[0];
  for (const id of STRATEGY_ORDER) if (counts[id] > counts[best]) best = id;
  return best;
}

export function residueStrategy(votes: readonly StrategyId[]): StrategyId {
  if (votes.length !== 4) throw new Error("a Level 3 residue takes four subproblem majorities");
  const sum = votes.reduce((total, vote) => total + STRATEGY_ORDER.indexOf(vote), 0);
  const id = STRATEGY_ORDER[sum % 3];
  if (!id) throw new Error("residue index");
  return id;
}

function sameWeights(left: Weights, right: Weights): boolean {
  return STRATEGY_ORDER.every((id) => left[id][0] === right[id][0] && left[id][1] === right[id][1] && left[id][2] === right[id][2]);
}

function chargeEdge(value: number, ops: OpCounter): void {
  ops.coordinate(1);
  const delta = value - PAIR_DOT_TARGET;
  ops.coordinate(1);
  const magnitude = Math.abs(delta);
  ops.coordinate(1);
  if (magnitude > TOLERANCE) throw new Error(`edge dot ${value} is outside tolerance`);
}

function chargeDelivery(inbox: readonly { body: string }[], body: string, ops: OpCounter): void {
  const last = inbox[inbox.length - 1];
  ops.coordinate(1);
  if (!last) throw new Error("message was not delivered");
  ops.coordinate(1);
  if (last.body !== body) throw new Error("delivered message body does not match");
}

function readStrategy(value: string | undefined, ops: OpCounter): StrategyId {
  ops.coordinate(1);
  if (value === "event-driven" || value === "n4-full-scan" || value === "hybrid") return value;
  throw new Error("message strategy");
}

function voteBody(from: number, strategy: StrategyId): string {
  return `vote:${from}:${strategy}`;
}

function readVote(body: string, ops: OpCounter, expectedFrom: number): StrategyId {
  const parts = body.split(":");
  ops.coordinate(1);
  if (parts.length !== 3 || parts[0] !== "vote") throw new Error("vote message");
  ops.coordinate(1);
  if (Number(parts[1]) !== expectedFrom) throw new Error("vote source");
  return readStrategy(parts[2], ops);
}

function rejectProbe(cell: TetrahedralCell, strategy: StrategyId): void {
  const probe = cell.commit(
    { strategy, kind: "probe" },
    { verified: false, strategy, source: "explicit unverified probe" },
  );
  if (probe.committed !== false || probe.reason !== "unverified") throw new Error("an unverified probe was accepted");
}

function finish(cell: TetrahedralCell, predicted: StrategyId, reference: StrategyId): {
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

export class Codebook {
  readonly cell: TetrahedralCell;
  readonly weights: Weights;

  constructor(id: string) {
    this.cell = new TetrahedralCell(id);
    const trained = this.cell.runPass(CALIBRATION_LABELS.map((label) => viewTask(PROTOTYPES[label], label, 4547)), true);
    this.weights = trained.weights;
    for (const label of STRATEGY_ORDER) {
      if (this.classify(PROTOTYPES[label]) !== label) throw new Error(`codebook missed prototype ${label}`);
    }
  }

  classify(view: ViewPoint): StrategyId {
    return argmaxStrategy(this.scores(view));
  }

  scores(view: ViewPoint): Scores {
    const row = this.cell.runPass([viewTask(view, "event-driven", 4547)], false).rows[0];
    if (!row) throw new Error("view forward produced no row");
    return row.central.compute.scores;
  }
}

export function referenceStrategy(groups: readonly (readonly ViewPoint[])[], classify: (view: ViewPoint) => StrategyId): StrategyId {
  if (groups.length >= 4 && groups.every((group) => group.length >= 4)) {
    const subs = groups.slice(0, 4).map((group) => majorityStrategy(group.slice(0, 4).map(classify)));
    return residueStrategy(subs);
  }
  const flat = groups.flat();
  if (flat.length >= 4) return majorityStrategy(flat.slice(0, 4).map(classify));
  const only = flat[0];
  if (!only) throw new Error("a task needs a view");
  return classify(only);
}

function level2Views(groups: readonly (readonly ViewPoint[])[]): readonly [ViewPoint, ViewPoint, ViewPoint, ViewPoint] {
  const first = groups[0];
  if (!first || first.length === 0) throw new Error("a task needs a view");
  if (first.length >= 4) return [first[0]!, first[1]!, first[2]!, first[3]!];
  const only = first[0]!;
  return [only, only, only, only];
}

function level3Views(groups: readonly (readonly ViewPoint[])[]): readonly (readonly [ViewPoint, ViewPoint, ViewPoint, ViewPoint])[] {
  if (groups.length >= 4 && groups.every((group) => group.length >= 4)) {
    return groups.slice(0, 4).map((group) => [group[0]!, group[1]!, group[2]!, group[3]!] as const);
  }
  const tetra = level2Views(groups);
  return [tetra, tetra, tetra, tetra];
}

type CellUse = {
  base: number;
  verification: number;
  coordination: number;
};

function capture(cell: TetrahedralCell): { base: number; verification: number } {
  return { base: cell.countedOperations.base, verification: cell.countedOperations.verification };
}

function delta(cell: TetrahedralCell, mark: { base: number; verification: number }, coordination: number): CellUse {
  return {
    base: cell.countedOperations.base - mark.base,
    verification: cell.countedOperations.verification - mark.verification,
    coordination,
  };
}

export class DepthEvaluator {
  readonly depth: 1 | 2 | 3;
  readonly cells: readonly TetrahedralCell[];
  readonly weightTrafficSkipped: number;
  setupBase = 0;
  setupVerification = 0;
  setupCoordination = 0;
  setupCritical = 0;
  private readonly cluster: TetrahedralCluster | null;
  private readonly level3: TetrahedralLevel3Cluster | null;
  private readonly coord: OpCounter[];

  constructor(depth: 1 | 2 | 3, name: string) {
    this.depth = depth;
    this.coord = Array.from({ length: 16 }, () => new OpCounter());
    if (depth === 1) {
      const codebook = new Codebook(`${name}-cell`);
      this.cells = [codebook.cell];
      this.cluster = null;
      this.level3 = null;
      this.weightTrafficSkipped = 0;
      this.setupBase = codebook.cell.countedOperations.base;
      this.setupVerification = codebook.cell.countedOperations.verification;
      this.setupCritical = this.setupBase + this.setupVerification;
      return;
    }
    if (depth === 2) {
      const books = SLOTS.map((slot) => new Codebook(`${name}-${slot}`));
      this.cells = books.map((book) => book.cell);
      this.cluster = new TetrahedralCluster([this.cells[0]!, this.cells[1]!, this.cells[2]!, this.cells[3]!]);
      this.level3 = null;
      this.weightTrafficSkipped = this.syncEqual(books.map((book) => book.weights), this.coord[0]!);
      this.finishSetup(books);
      return;
    }
    const level3 = new TetrahedralLevel3Cluster();
    this.level3 = level3;
    const live: TetrahedralCell[] = [];
    const weights: Weights[] = [];
    for (const cluster of SLOTS) {
      for (const cell of SLOTS) {
        const node = level3.cellAt(cluster, cell);
        const trained = node.runPass(CALIBRATION_LABELS.map((label) => viewTask(PROTOTYPES[label], label, 4547)), true);
        for (const label of STRATEGY_ORDER) {
          const row = node.runPass([viewTask(PROTOTYPES[label], "event-driven", 4547)], false).rows[0];
          if (!row || argmaxStrategy(row.central.compute.scores) !== label) throw new Error(`Level 3 codebook missed ${label}`);
        }
        live.push(node);
        weights.push(trained.weights);
      }
    }
    this.cells = live;
    this.cluster = null;
    this.weightTrafficSkipped = this.syncEqual(weights, this.coord[0]!);
    const base = live.reduce((sum, cell) => sum + cell.countedOperations.base, 0);
    const verification = live.reduce((sum, cell) => sum + cell.countedOperations.verification, 0);
    this.setupBase = base;
    this.setupVerification = verification;
    this.setupCoordination = this.coord.reduce((sum, counter) => sum + counter.coordination, 0);
    const widest = Math.max(...live.map((cell) => cell.countedOperations.base + cell.countedOperations.verification));
    this.setupCritical = widest + this.setupCoordination;
  }

  private finishSetup(books: readonly Codebook[]): void {
    this.setupBase = books.reduce((sum, book) => sum + book.cell.countedOperations.base, 0);
    this.setupVerification = books.reduce((sum, book) => sum + book.cell.countedOperations.verification, 0);
    this.setupCoordination = this.coord.reduce((sum, counter) => sum + counter.coordination, 0);
    const widest = Math.max(...books.map((book) => book.cell.countedOperations.base + book.cell.countedOperations.verification));
    this.setupCritical = widest + this.setupCoordination;
  }

  /** Level 3.1 gate: identical codebook snapshots are not put on the wire. */
  private syncEqual(weights: readonly Weights[], ops: OpCounter): number {
    const first = weights[0];
    if (!first) throw new Error("missing codebook");
    let skipped = 0;
    for (const snapshot of weights) {
      ops.coordinate(1);
      if (!sameWeights(snapshot, first)) throw new Error("codebook snapshots diverged before the run");
      skipped += 1;
    }
    return skipped;
  }

  run(groups: readonly (readonly ViewPoint[])[], seed: number, reference: StrategyId): DepthRun {
    if (this.depth === 1) return this.runLevel1(groups.flat(), seed, reference);
    if (this.depth === 2) return this.runLevel2(level2Views(groups), seed, reference);
    return this.runLevel3(level3Views(groups), seed, reference);
  }

  private runLevel1(views: readonly ViewPoint[], seed: number, reference: StrategyId): DepthRun {
    const cell = this.cells[0]!;
    const mark = capture(cell);
    const ops = new OpCounter();
    const acc = zeroScores();
    const votes: StrategyId[] = [];
    for (const view of views) {
      const row = cell.runPass([viewTask(view, "event-driven", seed)], false).rows[0];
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
    const gate = finish(cell, predicted, reference);
    const use = delta(cell, mark, 0);
    const base = use.base + ops.base;
    const verification = use.verification;
    const sequential = base + verification;
    return {
      predicted,
      ...gate,
      disagreement: votes.some((vote) => vote !== votes[0]),
      baseOperations: base,
      verificationOperations: verification,
      coordinationOperations: 0,
      sequentialOperations: sequential,
      criticalPathOperations: sequential,
      votes,
    };
  }

  private classifyCell(cell: TetrahedralCell, view: ViewPoint, seed: number): { vote: StrategyId; use: CellUse } {
    const mark = capture(cell);
    const row = cell.runPass([viewTask(view, "event-driven", seed)], false).rows[0];
    if (!row) throw new Error("missing view row");
    return { vote: argmaxStrategy(row.central.compute.scores), use: delta(cell, mark, 0) };
  }

  private exchangeAll(votes: readonly StrategyId[], cells: readonly TetrahedralCell[], cluster: TetrahedralCluster, counters: readonly OpCounter[]): void {
    for (const from of SLOTS) {
      for (const to of SLOTS) {
        if (from === to) continue;
        const body = voteBody(from, votes[from]!);
        const message = cluster.route(from, to, body, counters[from]);
        chargeDelivery(cells[to]!.inbox, body, counters[to]!);
        chargeEdge(message.edge_dot, counters[to]!);
        const parsed = readVote(body, counters[to]!, from);
        counters[to]!.coordinate(1);
        if (parsed !== votes[from]) throw new Error("vote message did not round-trip");
        rejectProbe(cells[to]!, parsed);
      }
    }
  }

  private runLevel2(views: readonly [ViewPoint, ViewPoint, ViewPoint, ViewPoint], seed: number, reference: StrategyId): DepthRun {
    const before = this.coord.map((counter) => counter.coordination);
    const marks = this.cells.map((cell) => capture(cell));
    const local = SLOTS.map((slot) => this.classifyCell(this.cells[slot]!, views[slot]!, seed));
    const votes = local.map((item) => item.vote) as [StrategyId, StrategyId, StrategyId, StrategyId];
    this.exchangeAll(votes, this.cells, this.cluster!, this.coord);
    const predicted = majorityStrategy(votes);
    const gate = finish(this.cells[0]!, predicted, reference);
    return this.collect(votes, predicted, gate, marks, before, 4);
  }

  private starExchange(
    votes: readonly StrategyId[],
    cells: readonly TetrahedralCell[],
    cluster: TetrahedralCluster,
    counters: readonly OpCounter[],
  ): void {
    const hub = 0 as Slot;
    for (const from of SLOTS) {
      if (from === hub) continue;
      const body = voteBody(from, votes[from]!);
      const message = cluster.route(from, hub, body, counters[from]);
      chargeDelivery(cluster.children[hub].inbox, body, counters[hub]!);
      chargeEdge(message.edge_dot, counters[hub]!);
      const parsed = readVote(body, counters[hub]!, from);
      counters[hub]!.coordinate(1);
      if (parsed !== votes[from]) throw new Error("hub vote did not round-trip");
      rejectProbe(cells[hub]!, parsed);
    }
    const majority = majorityStrategy(votes);
    for (const to of SLOTS) {
      if (to === hub) continue;
      const body = voteBody(hub, majority);
      const message = cluster.route(hub, to, body, counters[hub]);
      chargeDelivery(cluster.children[to].inbox, body, counters[to]!);
      chargeEdge(message.edge_dot, counters[to]!);
      const parsed = readVote(body, counters[to]!, hub);
      counters[to]!.coordinate(1);
      if (parsed !== majority) throw new Error("hub majority did not round-trip");
      rejectProbe(cells[to]!, parsed);
    }
    for (const from of SLOTS) {
      const to = ((from + 1) % 4) as Slot;
      const body = `evidence:${from}:${votes[from]}`;
      const message = cluster.route(from, to, body, counters[from]);
      chargeDelivery(cluster.children[to].inbox, body, counters[to]!);
      chargeEdge(message.edge_dot, counters[to]!);
      const parts = body.split(":");
      counters[to]!.coordinate(1);
      if (parts[0] !== "evidence" || Number(parts[1]) !== from) throw new Error("evidence ring");
      const strategy = readStrategy(parts[2], counters[to]!);
      counters[to]!.coordinate(1);
      if (strategy !== votes[from]) throw new Error("evidence vote");
      rejectProbe(cells[to]!, strategy);
    }
  }

  private runLevel3(
    groups: readonly (readonly [ViewPoint, ViewPoint, ViewPoint, ViewPoint])[],
    seed: number,
    reference: StrategyId,
  ): DepthRun {
    const level3 = this.level3!;
    const before = this.coord.map((counter) => counter.coordination);
    const marks = this.cells.map((cell) => capture(cell));
    const subs: StrategyId[] = [];
    const votes: StrategyId[] = [];
    for (const cluster of SLOTS) {
      const cells = SLOTS.map((slot) => level3.cellAt(cluster, slot));
      const local = SLOTS.map((slot) => this.classifyCell(cells[slot]!, groups[cluster]![slot]!, seed));
      const clusterVotes = local.map((item) => item.vote);
      const counters = SLOTS.map((slot) => this.coord[cluster * 4 + slot]!);
      this.starExchange(clusterVotes, cells, level3.clusters[cluster]!, counters);
      votes.push(...clusterVotes);
      subs.push(majorityStrategy(clusterVotes));
    }
    const outerCounters = SLOTS.map((slot) => this.coord[slot * 4]!);
    const outerCells = SLOTS.map((slot) => level3.cellAt(slot, 0));
    this.starExchange(subs, outerCells, level3.outer, outerCounters);
    const predicted = residueStrategy(subs);
    const gate = finish(level3.cellAt(0, 0), predicted, reference);
    const intra = this.collect(votes, predicted, gate, marks, before, 16);
    return { ...intra, disagreement: subs.some((vote) => vote !== subs[0]) };
  }

  private collect(
    votes: readonly StrategyId[],
    predicted: StrategyId,
    gate: ReturnType<typeof finish>,
    marks: readonly { base: number; verification: number }[],
    before: readonly number[],
    width: number,
  ): DepthRun {
    let base = 0;
    let verification = 0;
    let coordination = 0;
    let critical = 0;
    for (let index = 0; index < width; index += 1) {
      const cell = this.cells[index]!;
      const use = delta(cell, marks[index]!, this.coord[index]!.coordination - before[index]!);
      base += use.base;
      verification += use.verification;
      coordination += use.coordination;
      critical = Math.max(critical, use.base + use.verification + use.coordination);
    }
    return {
      predicted,
      ...gate,
      disagreement: votes.some((vote) => vote !== votes[0]),
      baseOperations: base,
      verificationOperations: verification,
      coordinationOperations: coordination,
      sequentialOperations: base + verification + coordination,
      criticalPathOperations: critical,
      votes,
    };
  }
}

export function pooledStrategy(scores: readonly Scores[]): StrategyId {
  const acc = zeroScores();
  for (const scoresOfView of scores) for (const id of STRATEGY_ORDER) acc[id] += scoresOfView[id];
  return argmaxStrategy(acc);
}
