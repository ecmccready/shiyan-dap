/**
 * Fixed-depth passes with the published 3-operation edge check.
 * Full mode matches the Level 2 and Level 3 fixtures.
 * Gated mode is Level 3.1: a hub star on real tetrahedral edges, a delta
 * check against the last adopted snapshot, and an early stop of weight
 * traffic once every snapshot is unchanged. The evidence ring still runs,
 * so an unverified probe is still rejected.
 * This file does not write the Level 4 plant.
 */
import {
  STRATEGY_ORDER,
  TetrahedralCell,
  type PassResult,
  type StrategyId,
  type TaskInput,
  type TaskStep,
  type Weights,
} from "./cell";
import { TetrahedralCluster, type Slot } from "./cluster";
import { PAIR_DOT_TARGET, TOLERANCE, OpCounter, type Vec3 } from "./geometry";
import { TetrahedralLevel3Cluster, level3Assignment } from "./level3";

const SLOTS: readonly Slot[] = [0, 1, 2, 3];

export type TaggedTask = {
  readonly task: TaskInput;
  readonly index: number;
};

export type TaskSignal = {
  readonly index: number;
  readonly verified: boolean;
  readonly probeRejected: boolean;
  readonly disagreement: boolean;
  readonly gateErrors: number;
  readonly selectorAgreement: boolean;
  readonly measuredBestAgreement: boolean;
  readonly referenceAgreement: boolean;
  readonly committed: boolean;
  readonly baseOperations: number;
  readonly verificationOperations: number;
};

export type DepthPassResult = {
  readonly depth: 1 | 2 | 3;
  readonly tasks: number;
  readonly baseOperations: number;
  readonly verificationOperations: number;
  readonly coordinationOperations: number;
  readonly sequentialOperations: number;
  readonly criticalPathOperations: number;
  readonly signals: readonly TaskSignal[];
  readonly gateErrors: number;
  readonly gateChecks: number;
};

type CellQuad = readonly [TetrahedralCell, TetrahedralCell, TetrahedralCell, TetrahedralCell];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readStrategy(value: unknown, ops: OpCounter): StrategyId {
  ops.coordinate(1);
  if (value === "event-driven") return "event-driven";
  ops.coordinate(1);
  if (value === "n4-full-scan") return "n4-full-scan";
  ops.coordinate(1);
  if (value === "hybrid") return "hybrid";
  throw new Error("message strategy");
}

function chargeEdge(value: number, ops: OpCounter): void {
  ops.coordinate(1);
  const delta = value - PAIR_DOT_TARGET;
  ops.coordinate(1);
  const magnitude = Math.abs(delta);
  ops.coordinate(1);
  if (magnitude > TOLERANCE) throw new Error(`edge dot ${value} is outside tolerance`);
}

export type CoordinationMode = "full" | "gated";

export type Traffic = {
  weightMessages: number;
  weightMessagesSkipped: number;
  evidenceMessages: number;
};

function cloneWeights(weights: Weights): Weights {
  return {
    "event-driven": [weights["event-driven"][0], weights["event-driven"][1], weights["event-driven"][2]],
    "n4-full-scan": [weights["n4-full-scan"][0], weights["n4-full-scan"][1], weights["n4-full-scan"][2]],
    hybrid: [weights.hybrid[0], weights.hybrid[1], weights.hybrid[2]],
  };
}

function chargeDelivery(inbox: readonly { body: string }[], body: string, ops: OpCounter): void {
  const last = inbox[inbox.length - 1];
  ops.coordinate(1);
  if (!last) throw new Error("message was not delivered");
  ops.coordinate(1);
  if (last.body !== body) throw new Error("delivered message body does not match");
}

function weightBody(pass: number, from: Slot, weights: Weights): string {
  return JSON.stringify({
    kind: "weights",
    pass,
    from,
    weights: STRATEGY_ORDER.map((id) => [weights[id][0], weights[id][1], weights[id][2]]),
  });
}

function readWeights(body: string, ops: OpCounter, expectedPass: number, expectedFrom: Slot): Weights {
  const parsed: unknown = JSON.parse(body);
  ops.coordinate(1);
  if (!isRecord(parsed) || parsed.kind !== "weights") throw new Error("weight message kind");
  ops.coordinate(1);
  if (parsed.pass !== expectedPass) throw new Error("weight message pass");
  ops.coordinate(1);
  if (parsed.from !== expectedFrom) throw new Error("weight message source");
  const rows: unknown = parsed.weights;
  ops.coordinate(1);
  if (!Array.isArray(rows) || rows.length !== STRATEGY_ORDER.length) throw new Error("weight message strategies");
  const out = {} as Record<StrategyId, Vec3>;
  STRATEGY_ORDER.forEach((id, index) => {
    const row: unknown = rows[index];
    ops.coordinate(1);
    if (!Array.isArray(row) || row.length !== 3) throw new Error("weight message width");
    const triple: number[] = [];
    for (const component of row) {
      ops.coordinate(1);
      if (typeof component !== "number" || !Number.isFinite(component)) throw new Error("weight message number");
      triple.push(component);
    }
    out[id] = [triple[0]!, triple[1]!, triple[2]!];
  });
  return out;
}

function sameWeights(parsed: Weights, snapshot: Weights, ops: OpCounter): void {
  for (const id of STRATEGY_ORDER) {
    for (let component = 0; component < 3; component += 1) {
      ops.coordinate(1);
      if (parsed[id][component] !== snapshot[id][component]) throw new Error("weight message did not round-trip");
    }
  }
}

function evidenceBody(pass: number, from: Slot, rows: readonly TaskStep[]): string {
  return JSON.stringify({
    kind: "evidence",
    pass,
    from,
    tasks: rows.map((row) => ({
      workload: row.workload,
      seed: row.seed,
      addr_w: row.addr_w,
      strategy: row.tetrahedral_predicted,
      verified: row.central.evidence.verified,
      committed: row.committed,
      committed_strategy: row.committed_strategy,
      probe_rejected: row.probe_rejected,
    })),
  });
}

function readEvidence(body: string, ops: OpCounter, expectedPass: number, expectedFrom: Slot, rows: readonly TaskStep[]) {
  const parsed: unknown = JSON.parse(body);
  ops.coordinate(1);
  if (!isRecord(parsed) || parsed.kind !== "evidence") throw new Error("evidence message kind");
  ops.coordinate(1);
  if (parsed.pass !== expectedPass) throw new Error("evidence message pass");
  ops.coordinate(1);
  if (parsed.from !== expectedFrom) throw new Error("evidence message source");
  const tasks: unknown = parsed.tasks;
  ops.coordinate(1);
  if (!Array.isArray(tasks) || tasks.length !== rows.length) throw new Error("evidence message length");
  return tasks.map((item, index) => {
    const row = rows[index]!;
    ops.coordinate(1);
    if (!isRecord(item)) throw new Error("evidence task");
    ops.coordinate(1);
    if (item.workload !== row.workload) throw new Error("evidence workload");
    ops.coordinate(1);
    if (item.seed !== row.seed) throw new Error("evidence seed");
    ops.coordinate(1);
    if (item.addr_w !== row.addr_w) throw new Error("evidence address width");
    const strategy = readStrategy(item.strategy, ops);
    ops.coordinate(1);
    if (strategy !== row.tetrahedral_predicted) throw new Error("evidence strategy");
    ops.coordinate(1);
    if (typeof item.verified !== "boolean" || item.verified !== row.central.evidence.verified) throw new Error("evidence flag");
    ops.coordinate(1);
    if (typeof item.committed !== "boolean" || item.committed !== row.committed) throw new Error("evidence commit");
    ops.coordinate(1);
    if (typeof item.probe_rejected !== "boolean" || item.probe_rejected !== row.probe_rejected) throw new Error("evidence probe");
    const committedStrategy = item.committed_strategy;
    ops.coordinate(1);
    if (!(committedStrategy === null || committedStrategy === "event-driven" || committedStrategy === "n4-full-scan" || committedStrategy === "hybrid")) {
      throw new Error("evidence committed strategy");
    }
    ops.coordinate(1);
    if (committedStrategy !== row.committed_strategy) throw new Error("evidence committed strategy mismatch");
    return { strategy, verified: item.verified === true };
  });
}

function weightsEqual(left: Weights, right: Weights): boolean {
  return STRATEGY_ORDER.every((id) => left[id][0] === right[id][0] && left[id][1] === right[id][1] && left[id][2] === right[id][2]);
}

function peerCheck(
  cell: TetrahedralCell,
  task: TaskInput,
  verified: boolean,
  strategy: StrategyId,
  flagCounter: OpCounter,
): { probeRejected: boolean; gateErrors: number } {
  flagCounter.verify(1);
  const flagMatches = verified === task.strategies[strategy].bit_exact;
  const commit = cell.commit(
    { strategy, kind: "task" },
    { verified, strategy, source: "adaptive depth peer check of the committed bit_exact flag" },
  );
  const probe = cell.commit(
    { strategy, kind: "probe" },
    { verified: false, strategy, source: "explicit unverified probe" },
  );
  const probeRejected = probe.committed === false && probe.reason === "unverified";
  let gateErrors = 0;
  if (commit.committed !== (verified === true)) gateErrors += 1;
  if (!probeRejected) gateErrors += 1;
  if (!flagMatches) gateErrors += 1;
  return { probeRejected, gateErrors };
}

function signalOf(index: number, row: TaskStep, peerProbe: boolean, peerGateErrors: number): TaskSignal {
  const probeRejected = row.probe_rejected && peerProbe;
  return {
    index,
    verified: row.central.evidence.verified,
    probeRejected,
    disagreement: row.selector_agreement !== true,
    gateErrors: (row.probe_rejected ? 0 : 1) + peerGateErrors,
    selectorAgreement: row.selector_agreement,
    measuredBestAgreement: row.measured_best_agreement,
    referenceAgreement: row.reference_output_agreement && probeRejected,
    committed: row.committed,
    baseOperations: row.base_operations,
    verificationOperations: row.verification_operations,
  };
}

type ExchangeResult = {
  readonly signals: TaskSignal[];
  readonly peerVerification: number[];
  readonly peerErrors: number;
  readonly peerChecks: number;
  readonly peerProbe: boolean[][];
  readonly peerGate: number[][];
  readonly mean: Weights;
};

function deliverWeights(
  cluster: TetrahedralCluster,
  cells: CellQuad,
  from: Slot,
  to: Slot,
  weights: Weights,
  ops: readonly OpCounter[],
  pass: number,
): Weights {
  const body = weightBody(pass, from, weights);
  const message = cluster.route(from, to, body, ops[from]);
  chargeDelivery(cells[to]!.inbox, body, ops[to]!);
  chargeEdge(message.edge_dot, ops[to]!);
  const parsed = readWeights(body, ops[to]!, pass, from);
  sameWeights(parsed, weights, ops[to]!);
  return parsed;
}

function snapshotUnchanged(snapshot: Weights, previous: Weights | undefined, ops: OpCounter): boolean {
  let same = previous !== undefined;
  for (const id of STRATEGY_ORDER) {
    for (let component = 0; component < 3; component += 1) {
      ops.coordinate(1);
      if (!previous || snapshot[id][component] !== previous[id][component]) same = false;
    }
  }
  return same;
}

function installMean(cell: TetrahedralCell, mean: Weights, ops: OpCounter): Weights {
  return cell.adoptMean([mean, mean, mean, mean], ops);
}

function exchangeOneCluster(
  cluster: TetrahedralCluster,
  cells: CellQuad,
  buckets: readonly (readonly TaggedTask[])[],
  local: readonly PassResult[],
  ops: readonly OpCounter[],
  pass: number,
  mode: CoordinationMode,
  traffic: Traffic,
  previous: readonly Weights[] | null,
): ExchangeResult {
  const snapshots = SLOTS.map((slot) => local[slot]!.weights);
  const received: Weights[][] = SLOTS.map(() => new Array<Weights>(4));
  const unchanged = SLOTS.map((slot) => mode === "gated" && snapshotUnchanged(snapshots[slot]!, previous?.[slot], ops[slot]!));
  const skipWeights = mode === "gated" && unchanged.every(Boolean);
  if (skipWeights) {
    traffic.weightMessagesSkipped += 12;
    for (const slot of SLOTS) received[slot]![slot] = snapshots[slot]!;
  } else if (mode === "gated") {
    const gathered: Weights[] = new Array(4);
    gathered[0] = snapshots[0]!;
    for (const from of SLOTS) {
      if (from === 0) continue;
      if (unchanged[from]) {
        traffic.weightMessagesSkipped += 1;
        ops[0]!.coordinate(1);
        gathered[from] = snapshots[from]!;
      } else {
        traffic.weightMessages += 1;
        gathered[from] = deliverWeights(cluster, cells, from, 0, snapshots[from]!, ops, pass);
      }
    }
    const mean = cells[0]!.adoptMean(gathered as [Weights, Weights, Weights, Weights], ops[0]!);
    received[0]![0] = mean;
    for (const to of SLOTS) {
      if (to === 0) continue;
      traffic.weightMessages += 1;
      const delivered = deliverWeights(cluster, cells, 0, to, mean, ops, pass);
      received[to]![to] = installMean(cells[to]!, delivered, ops[to]!);
    }
    for (const slot of SLOTS) {
      for (const from of SLOTS) {
        if (!received[slot]![from]) received[slot]![from] = slot === 0 ? gathered[from]! : mean;
      }
    }
  } else {
    for (const from of SLOTS) {
      received[from]![from] = snapshots[from]!;
      for (const to of SLOTS) {
        if (from === to) continue;
        traffic.weightMessages += 1;
        received[to]![from] = deliverWeights(cluster, cells, from, to, snapshots[from]!, ops, pass);
      }
    }
  }
  const peerProbe: boolean[][] = SLOTS.map((slot) => buckets[slot]!.map(() => true));
  const peerGate: number[][] = SLOTS.map((slot) => buckets[slot]!.map(() => 0));
  const peerVerification = [0, 0, 0, 0];
  let peerErrors = 0;
  let peerChecks = 0;
  for (const from of SLOTS) {
    const to = ((from + 1) % 4) as Slot;
    const rows = local[from]!.rows;
    const body = evidenceBody(pass, from, rows);
    traffic.evidenceMessages += 1;
    const message = cluster.route(from, to, body, ops[from]);
    chargeDelivery(cells[to]!.inbox, body, ops[to]!);
    chargeEdge(message.edge_dot, ops[to]!);
    const decoded = readEvidence(body, ops[to]!, pass, from, rows);
    const verificationBefore = cells[to]!.countedOperations.verification;
    const flagCounter = new OpCounter();
    decoded.forEach((item, index) => {
      const verdict = peerCheck(cells[to]!, buckets[from]![index]!.task, item.verified, item.strategy, flagCounter);
      peerProbe[from]![index] = verdict.probeRejected;
      peerGate[from]![index] = verdict.gateErrors;
      peerChecks += 3;
      peerErrors += verdict.gateErrors;
    });
    peerVerification[to] = cells[to]!.countedOperations.verification - verificationBefore + flagCounter.verification;
  }
  const means = skipWeights
    ? SLOTS.map((slot) => snapshots[slot]!)
    : mode === "gated"
      ? SLOTS.map((slot) => received[slot]![slot]!)
      : SLOTS.map((slot) => cells[slot]!.adoptMean(
        SLOTS.map((from) => {
          const weights = received[slot]![from];
          if (!weights) throw new Error("missing weight snapshot");
          return weights;
        }) as [Weights, Weights, Weights, Weights],
        ops[slot]!,
      ));
  if (!means.every((weights) => weightsEqual(weights, means[0]!))) throw new Error("cluster mean diverged");
  const signals = SLOTS.flatMap((slot) => buckets[slot]!.map((item, index) =>
    signalOf(item.index, local[slot]!.rows[index]!, peerProbe[slot]![index]!, peerGate[slot]![index]!)));
  const mean = means[0];
  if (!mean) throw new Error("cluster mean was not recorded");
  return { signals, peerVerification, peerErrors, peerChecks, peerProbe, peerGate, mean };
}

function cellTotals(
  local: readonly PassResult[],
  peerVerification: readonly number[],
  coordination: readonly number[],
): { base: number; verification: number; coordination: number; critical: number } {
  let base = 0;
  let verification = 0;
  let coordinationTotal = 0;
  let critical = 0;
  local.forEach((result, index) => {
    const cellBase = result.C_computation;
    const cellVerification = result.verification_operations + (peerVerification[index] ?? 0);
    const cellCoordination = coordination[index] ?? 0;
    base += cellBase;
    verification += cellVerification;
    coordinationTotal += cellCoordination;
    critical = Math.max(critical, cellBase + cellVerification + cellCoordination);
  });
  return { base, verification, coordination: coordinationTotal, critical };
}

export class CoordinationMachine {
  readonly depth: 1 | 2 | 3;
  readonly mode: CoordinationMode;
  readonly traffic: Traffic = { weightMessages: 0, weightMessagesSkipped: 0, evidenceMessages: 0 };
  private readonly cell: TetrahedralCell | null;
  private readonly quad: CellQuad | null;
  private readonly cluster: TetrahedralCluster | null;
  private readonly level3: TetrahedralLevel3Cluster | null;
  private readonly intraOps: OpCounter[][];
  private readonly interOps: OpCounter[][];
  private readonly lastCluster: (Weights[] | null)[] = [null, null, null, null];
  private lastGlobal: Weights | null = null;
  private pass = 0;

  constructor(depth: 1 | 2 | 3, name: string, mode: CoordinationMode = "full") {
    this.depth = depth;
    this.mode = depth === 3 ? mode : "full";
    this.intraOps = SLOTS.map(() => SLOTS.map(() => new OpCounter()));
    this.interOps = SLOTS.map(() => SLOTS.map(() => new OpCounter()));
    if (depth === 1) {
      this.cell = new TetrahedralCell(name);
      this.quad = null;
      this.cluster = null;
      this.level3 = null;
      return;
    }
    this.cell = null;
    if (depth === 2) {
      const cells = SLOTS.map((slot) => new TetrahedralCell(`${name}-${slot}`));
      this.quad = [cells[0]!, cells[1]!, cells[2]!, cells[3]!];
      this.cluster = new TetrahedralCluster(this.quad);
      this.level3 = null;
      return;
    }
    this.quad = null;
    this.cluster = null;
    this.level3 = new TetrahedralLevel3Cluster();
  }

  run(tasks: readonly TaggedTask[]): DepthPassResult {
    this.pass += 1;
    if (tasks.length === 0) {
      return {
        depth: this.depth,
        tasks: 0,
        baseOperations: 0,
        verificationOperations: 0,
        coordinationOperations: 0,
        sequentialOperations: 0,
        criticalPathOperations: 0,
        signals: [],
        gateErrors: 0,
        gateChecks: 0,
      };
    }
    if (this.depth === 1) return this.runLevel1(tasks);
    if (this.depth === 2) return this.runLevel2(tasks);
    return this.runLevel3(tasks);
  }

  private runLevel1(tasks: readonly TaggedTask[]): DepthPassResult {
    const result = this.cell!.runPass(tasks.map((item) => item.task), true);
    const signals = tasks.map((item, index) => signalOf(item.index, result.rows[index]!, true, 0));
    const sequential = result.C_computation + result.verification_operations;
    return {
      depth: 1,
      tasks: tasks.length,
      baseOperations: result.C_computation,
      verificationOperations: result.verification_operations,
      coordinationOperations: 0,
      sequentialOperations: sequential,
      criticalPathOperations: sequential,
      signals,
      gateErrors: result.gate_errors,
      gateChecks: result.gate_checks,
    };
  }

  private runLevel2(tasks: readonly TaggedTask[]): DepthPassResult {
    const buckets: TaggedTask[][] = SLOTS.map(() => []);
    tasks.forEach((item, local) => buckets[local % 4]!.push(item));
    const local = SLOTS.map((slot) => this.quad![slot]!.runPass(buckets[slot]!.map((item) => item.task), true));
    const before = this.intraOps[0]!.map((counter) => counter.coordination);
    const exchanged = exchangeOneCluster(
      this.cluster!,
      this.quad!,
      buckets,
      local,
      this.intraOps[0]!,
      this.pass,
      "full",
      this.traffic,
      null,
    );
    const coordination = SLOTS.map((slot) => this.intraOps[0]![slot]!.coordination - before[slot]!);
    const totals = cellTotals(local, exchanged.peerVerification, coordination);
    const sequential = totals.base + totals.verification + totals.coordination;
    const gateErrors = local.reduce((sum, result) => sum + result.gate_errors, 0) + exchanged.peerErrors;
    const gateChecks = local.reduce((sum, result) => sum + result.gate_checks, 0) + exchanged.peerChecks;
    return {
      depth: 2,
      tasks: tasks.length,
      baseOperations: totals.base,
      verificationOperations: totals.verification,
      coordinationOperations: totals.coordination,
      sequentialOperations: sequential,
      criticalPathOperations: totals.critical,
      signals: exchanged.signals,
      gateErrors,
      gateChecks,
    };
  }

  private runLevel3(tasks: readonly TaggedTask[]): DepthPassResult {
    const level3 = this.level3!;
    const buckets: TaggedTask[][][] = SLOTS.map(() => SLOTS.map(() => []));
    tasks.forEach((item, local) => {
      const assigned = level3Assignment(local);
      buckets[assigned.cluster_slot]![assigned.cell_slot]!.push(item);
    });
    const local = SLOTS.map((cluster) => SLOTS.map((cell) =>
      level3.cellAt(cluster, cell).runPass(buckets[cluster]![cell]!.map((item) => item.task), true)));
    const intraBefore = this.intraOps.map((row) => row.map((counter) => counter.coordination));
    const interBefore = this.interOps.map((row) => row.map((counter) => counter.coordination));
    const intraPeer = SLOTS.map(() => [0, 0, 0, 0]);
    const interPeer = SLOTS.map(() => [0, 0, 0, 0]);
    let peerErrors = 0;
    let peerChecks = 0;
    const intraProbe: boolean[][][] = SLOTS.map((cluster) => buckets[cluster]!.map((bucket) => bucket.map(() => true)));
    const intraGate: number[][][] = SLOTS.map((cluster) => buckets[cluster]!.map((bucket) => bucket.map(() => 0)));
    const means: Weights[] = [];

    for (const cluster of SLOTS) {
      const cells = SLOTS.map((cell) => level3.cellAt(cluster, cell)) as unknown as CellQuad;
      const clusterLocal = local[cluster]!;
      const exchanged = exchangeOneCluster(
        level3.clusters[cluster]!,
        cells,
        buckets[cluster]!,
        clusterLocal,
        this.intraOps[cluster]!,
        this.pass,
        this.mode,
        this.traffic,
        this.lastCluster[cluster] ?? null,
      );
      exchanged.peerVerification.forEach((value, cell) => {
        intraPeer[cluster]![cell] = value;
      });
      peerErrors += exchanged.peerErrors;
      peerChecks += exchanged.peerChecks;
      intraProbe[cluster] = exchanged.peerProbe;
      intraGate[cluster] = exchanged.peerGate;
      means[cluster] = exchanged.mean;
    }

    const clusterSame = SLOTS.map((slot) => this.mode === "gated" && this.lastGlobal !== null && snapshotUnchanged(means[slot]!, this.lastGlobal, this.interOps[slot]![0]!));
    const skipInterWeights = this.mode === "gated" && clusterSame.every(Boolean);
    const received: Weights[][] = SLOTS.map(() => new Array<Weights>(4));
    if (skipInterWeights) {
      this.traffic.weightMessagesSkipped += 12;
      for (const slot of SLOTS) received[slot]![slot] = means[slot]!;
    } else if (this.mode === "gated") {
      const gathered: Weights[] = new Array(4);
      gathered[0] = means[0]!;
      for (const from of SLOTS) {
        if (from === 0) continue;
        if (clusterSame[from]) {
          this.traffic.weightMessagesSkipped += 1;
          this.interOps[0]![0]!.coordinate(1);
          gathered[from] = means[from]!;
        } else {
          this.traffic.weightMessages += 1;
          const body = weightBody(this.pass, from, means[from]!);
          const message = level3.outer.route(from, 0, body, this.interOps[from]![0]);
          chargeDelivery(level3.clusters[0]!.inbox, body, this.interOps[0]![0]!);
          chargeEdge(message.edge_dot, this.interOps[0]![0]!);
          const parsed = readWeights(body, this.interOps[0]![0]!, this.pass, from);
          sameWeights(parsed, means[from]!, this.interOps[0]![0]!);
          gathered[from] = parsed;
        }
      }
      const mean = level3.cellAt(0, 0).adoptMean(gathered as [Weights, Weights, Weights, Weights], this.interOps[0]![0]!);
      received[0]![0] = mean;
      for (const to of SLOTS) {
        if (to === 0) continue;
        this.traffic.weightMessages += 1;
        const body = weightBody(this.pass, 0, mean);
        const message = level3.outer.route(0, to, body, this.interOps[0]![0]);
        chargeDelivery(level3.clusters[to]!.inbox, body, this.interOps[to]![0]!);
        chargeEdge(message.edge_dot, this.interOps[to]![0]!);
        const parsed = readWeights(body, this.interOps[to]![0]!, this.pass, 0);
        sameWeights(parsed, mean, this.interOps[to]![0]!);
        received[to]![0] = parsed;
      }
    } else {
      for (const from of SLOTS) {
        received[from]![from] = means[from]!;
        for (const to of SLOTS) {
          if (from === to) continue;
          this.traffic.weightMessages += 1;
          const body = weightBody(this.pass, from, means[from]!);
          const message = level3.outer.route(from, to, body, this.interOps[from]![0]);
          chargeDelivery(level3.clusters[to]!.inbox, body, this.interOps[to]![0]!);
          chargeEdge(message.edge_dot, this.interOps[to]![0]!);
          const parsed = readWeights(body, this.interOps[to]![0]!, this.pass, from);
          sameWeights(parsed, means[from]!, this.interOps[to]![0]!);
          received[to]![from] = parsed;
        }
      }
    }
    const interProbe: boolean[][][] = SLOTS.map((cluster) => buckets[cluster]!.map((bucket) => bucket.map(() => true)));
    const interGate: number[][][] = SLOTS.map((cluster) => buckets[cluster]!.map((bucket) => bucket.map(() => 0)));
    for (const from of SLOTS) {
      const to = ((from + 1) % 4) as Slot;
      const owned = SLOTS.flatMap((cell) => buckets[from]![cell]!.map((item, index) => ({
        item,
        row: local[from]![cell]!.rows[index]!,
      })));
      const rows = owned.map((item) => item.row);
      const body = evidenceBody(this.pass, from, rows);
      this.traffic.evidenceMessages += 1;
      const message = level3.outer.route(from, to, body, this.interOps[from]![0]);
      chargeDelivery(level3.clusters[to]!.inbox, body, this.interOps[to]![0]!);
      chargeEdge(message.edge_dot, this.interOps[to]![0]!);
      const decoded = readEvidence(body, this.interOps[to]![0]!, this.pass, from, rows);
      const representative = level3.cellAt(to, 0);
      const verificationBefore = representative.countedOperations.verification;
      const flagCounter = new OpCounter();
      decoded.forEach((item, index) => {
        const verdict = peerCheck(representative, owned[index]!.item.task, item.verified, item.strategy, flagCounter);
        const located = locate(buckets[from]!, owned[index]!.item.index);
        interProbe[from]![located.cell]![located.offset] = verdict.probeRejected;
        interGate[from]![located.cell]![located.offset] = verdict.gateErrors;
        peerChecks += 3;
        peerErrors += verdict.gateErrors;
      });
      interPeer[to]![0] += representative.countedOperations.verification - verificationBefore + flagCounter.verification;
    }
    let globalMean: Weights;
    if (skipInterWeights) {
      if (!this.lastGlobal) throw new Error("Level 3 early stop has no adopted snapshot");
      globalMean = this.lastGlobal;
    } else if (this.mode === "gated") {
      const hub = received[0]![0];
      if (!hub) throw new Error("Level 3 hub did not adopt a mean");
      globalMean = hub;
      for (const cluster of SLOTS) {
        for (const cell of SLOTS) {
          if (cluster === 0 && cell === 0) continue;
          const source = cluster === 0 ? hub : received[cluster]![0];
          if (!source) throw new Error("Level 3 broadcast is missing");
          installMean(level3.cellAt(cluster, cell), source, this.interOps[cluster]![cell]!);
        }
      }
    } else {
      const group = SLOTS.map((from) => {
        const weights = received[0]![from];
        if (!weights) throw new Error("Level 3 exchange is missing a snapshot");
        return weights;
      }) as [Weights, Weights, Weights, Weights];
      let adopted: Weights | null = null;
      for (const cluster of SLOTS) {
        for (const cell of SLOTS) {
          adopted = level3.cellAt(cluster, cell).adoptMean(group, this.interOps[cluster]![cell]!);
        }
      }
      if (!adopted) throw new Error("Level 3 mean was not adopted");
      globalMean = adopted;
    }
    this.lastGlobal = cloneWeights(globalMean);
    for (const cluster of SLOTS) {
      this.lastCluster[cluster] = SLOTS.map(() => cloneWeights(globalMean));
    }

    const signals = SLOTS.flatMap((cluster) => SLOTS.flatMap((cell) => buckets[cluster]![cell]!.map((item, index) => {
      const row = local[cluster]![cell]!.rows[index]!;
      const peerOk = intraProbe[cluster]![cell]![index]! && interProbe[cluster]![cell]![index]!;
      const peerErrorsForTask = (intraGate[cluster]![cell]![index] ?? 0) + (interGate[cluster]![cell]![index] ?? 0);
      return signalOf(item.index, row, peerOk, peerErrorsForTask);
    })));

    let base = 0;
    let localVerification = 0;
    let verification = 0;
    let coordination = 0;
    let intraCritical = 0;
    let interCritical = 0;
    for (const cluster of SLOTS) {
      for (const cell of SLOTS) {
        const cellBase = local[cluster]![cell]!.C_computation;
        const cellLocalVerification = local[cluster]![cell]!.verification_operations;
        const cellPeer = (intraPeer[cluster]![cell] ?? 0) + (interPeer[cluster]![cell] ?? 0);
        const level2 = this.intraOps[cluster]![cell]!.coordination - intraBefore[cluster]![cell]!;
        const level3Coordination = this.interOps[cluster]![cell]!.coordination - interBefore[cluster]![cell]!;
        base += cellBase;
        localVerification += cellLocalVerification;
        verification += cellLocalVerification + cellPeer;
        coordination += level2 + level3Coordination;
        intraCritical = Math.max(intraCritical, cellBase + cellLocalVerification + (intraPeer[cluster]![cell] ?? 0) + level2);
        interCritical = Math.max(interCritical, (interPeer[cluster]![cell] ?? 0) + level3Coordination);
      }
    }
    const gateErrors = local.reduce((sum, row) => row.reduce((inner, result) => inner + result.gate_errors, sum), 0) + peerErrors;
    const gateChecks = local.reduce((sum, row) => row.reduce((inner, result) => inner + result.gate_checks, sum), 0) + peerChecks;
    const sequential = base + verification + coordination;
    void localVerification;
    return {
      depth: 3,
      tasks: tasks.length,
      baseOperations: base,
      verificationOperations: verification,
      coordinationOperations: coordination,
      sequentialOperations: sequential,
      criticalPathOperations: intraCritical + interCritical,
      signals,
      gateErrors,
      gateChecks,
    };
  }
}

function locate(buckets: readonly (readonly TaggedTask[])[], index: number): { cell: number; offset: number } {
  for (let cell = 0; cell < buckets.length; cell += 1) {
    const offset = buckets[cell]!.findIndex((item) => item.index === index);
    if (offset >= 0) return { cell, offset };
  }
  throw new Error(`task ${index} was not in the cluster`);
}
