/**
 * Virtual Silicon V0.8 Level 2 parent.
 * Four sealed Level 1 children. The parent uses load, step, commit, accept, and fold.
 * Fold throws because Level 3 is not built. This module does not modify V0.7.
 */
import { MODULUS } from "./cell";
import { FOUR_CELL } from "./cluster-v04";
import {
  addAccounting,
  aggregateCommitted,
  blankAccounting,
  type AggregateResult,
} from "./accounting-v08";
import {
  CELL_COUNT,
  CELLS_PER_CHILD,
  CHILD_COUNT,
  LEVEL2_PORT_WIDTH,
  childMessages,
  sealUnit,
} from "./cluster-v08";
import { INTER_CLUSTER_BONDS, deliverInterCluster } from "./routing-v08";
import {
  FLAT_ORDER,
  LEVEL1_PORT_WIDTH,
  PORT_COUNT,
  PORT_PUBLISH_OPS,
  PORT_READ_OPS,
  PORT_WRITE_OPS,
  PUBLISHED_CLUSTER_WORDS,
  Level0Cell,
  Level1Cluster,
  driveFlat,
  type CommittedView,
  type PortMessages,
  type TetrahedralUnit,
  type UnitAccounting,
} from "./tetrahedral-unit-v07";

export const LEVEL2_INTERFACE_RULE =
  "Level2Supercluster has four ports, six edges, and load, step, commit, accept, fold, and accounting. The frozen TetrahedralUnit level union is 0 or 1, and the frozen CommittedView level union is the same. This file does not edit that union. The Level 2 commit view uses level 2 on the V0.8 view type. A later Level 3 can hold four of these units and call the same methods. fold throws because Level 3 is not built.";

export const LEVEL2_COMMIT_RULE =
  "Commit is the barrier. After each child commits, the only words that may cross to the parent are that child's committed ports, edges, and outcome. Inter-cluster routes read those committed edges and call accept on the destination child. Aggregation reads the committed views captured at commit, not a private register. A route before commit throws inside the child accept.";

export const LEVEL2_ORDER = [
  "load",
  "forward-0",
  "forward-1",
  "forward-2",
  "forward-3",
  "step-0",
  "step-1",
  "step-2",
  "step-3",
  "commit-0",
  "commit-1",
  "commit-2",
  "commit-3",
  "route-0-1-ab",
  "route-0-1-ba",
  "route-0-2-ab",
  "route-0-2-ba",
  "route-0-3-ab",
  "route-0-3-ba",
  "route-1-2-ab",
  "route-1-2-ba",
  "route-1-3-ab",
  "route-1-3-ba",
  "route-2-3-ab",
  "route-2-3-ba",
  "aggregate-port-0",
  "aggregate-port-1",
  "aggregate-port-2",
  "aggregate-port-3",
  "aggregate-edge-0",
  "aggregate-edge-1",
  "aggregate-edge-2",
  "aggregate-edge-3",
  "aggregate-edge-4",
  "aggregate-edge-5",
  "aggregate-outcome",
  "commit",
] as const;

export type Level2View = {
  readonly level: 2;
  readonly ports: CommittedView["ports"];
  readonly edges: CommittedView["edges"];
  readonly outcome: number;
};

type ChildQuad = readonly [TetrahedralUnit, TetrahedralUnit, TetrahedralUnit, TetrahedralUnit];

export class Level2Supercluster {
  readonly level = 2 as const;
  readonly portCount = 4 as const;
  readonly edgeCount = 6 as const;

  readonly #children: ChildQuad;
  #trace: string[] = [];
  #views: CommittedView[] | null = null;
  #aggregate: AggregateResult | null = null;
  #published: number[] = [];
  #external: number[] = [];
  #featureCrossingOps = 0;
  #featureCrossings = 0;
  #publishOps = 0;
  #publishCrossings = 0;
  #parentReadOps = 0;
  #parentReads = 0;
  #routeOps = 0;
  #directedMessages = 0;
  #aggregationOps = 0;
  #aggregations = 0;
  #loaded = false;
  #stepped = false;
  #committed = false;

  constructor(children: readonly [Level1Cluster, Level1Cluster, Level1Cluster, Level1Cluster]) {
    if (children.length !== CHILD_COUNT || new Set(children).size !== CHILD_COUNT) {
      throw new Error("a Level 2 parent wraps four distinct Level 1 children");
    }
    this.#children = [sealUnit(children[0]), sealUnit(children[1]), sealUnit(children[2]), sealUnit(children[3])];
    for (const child of this.#children) {
      if (child.level !== 1 || child.portCount !== 4 || child.edgeCount !== 6) {
        throw new Error("a Level 2 child must be a Level 1 unit");
      }
    }
  }

  load(messages: PortMessages): void {
    if (this.#loaded) throw new Error("a Level 2 unit loads once");
    if (messages.length !== PORT_COUNT) throw new Error("a Level 2 unit has four ports");
    this.#trace.push("load");
    let ops = 0;
    for (let port = 0; port < PORT_COUNT; port += 1) {
      const message = messages[port]!;
      if (message.length !== LEVEL2_PORT_WIDTH) throw new Error("a Level 2 port carries 16 child feature words");
      const forwarded: number[] = [];
      for (const inbound of message) {
        const read = inbound;
        ops += 1;
        forwarded.push(read);
        ops += 1;
      }
      this.#trace.push(`forward-${port}`);
      this.#children[port]!.load(childMessages(forwarded));
    }
    const expected = CHILD_COUNT * LEVEL2_PORT_WIDTH * PORT_WRITE_OPS;
    if (ops !== expected) throw new Error("Level 2 feature crossing drifted");
    this.#featureCrossingOps = ops;
    this.#featureCrossings = CHILD_COUNT * LEVEL2_PORT_WIDTH;
    this.#loaded = true;
  }

  step(): void {
    if (!this.#loaded || this.#stepped) throw new Error("step requires one load and runs once");
    for (let child = 0; child < CHILD_COUNT; child += 1) {
      this.#children[child]!.step();
      this.#trace.push(`step-${child}`);
    }
    const views: CommittedView[] = [];
    for (let child = 0; child < CHILD_COUNT; child += 1) {
      views.push(this.#children[child]!.commit());
      this.#trace.push(`commit-${child}`);
    }
    for (const bond of INTER_CLUSTER_BONDS) {
      this.#route(views, bond, "ab");
      this.#route(views, bond, "ba");
    }
    const aggregate = aggregateCommitted({
      ports: views.map((view) => view.outcome),
      edgePairs: INTER_CLUSTER_BONDS.map((bond) => [views[bond.a]!.edges[bond.aEdge]!, views[bond.b]!.edges[bond.bEdge]!] as const),
    }, this.#trace, "aggregate");
    this.#views = views;
    this.#aggregate = aggregate;
    this.#aggregationOps = aggregate.ops;
    this.#aggregations = aggregate.aggregations;
    this.#stepped = true;
  }

  #route(views: readonly CommittedView[], bond: (typeof INTER_CLUSTER_BONDS)[number], direction: "ab" | "ba"): void {
    const forward = direction === "ab";
    const destIndex = forward ? bond.b : bond.a;
    const ops = deliverInterCluster(views, bond, direction, (edge, residue) => {
      this.#children[destIndex]!.accept(edge, residue);
    });
    this.#routeOps += ops;
    this.#directedMessages += 1;
    this.#trace.push(`route-${bond.a}-${bond.b}-${direction}`);
  }

  commit(): Level2View {
    if (!this.#aggregate) throw new Error("commit requires a step");
    if (!this.#committed) {
      const words = [...this.#aggregate.ports, ...this.#aggregate.edges, this.#aggregate.outcome];
      let publish = 0;
      for (const value of words) {
        const read = value;
        publish += 1;
        this.#published.push(read);
        publish += 1;
      }
      let reads = 0;
      for (const value of this.#published) {
        const read = value;
        reads += 1;
        const legal = Number.isInteger(read) && read >= 0 && read < MODULUS;
        reads += 1;
        if (!legal) throw new Error("published Level 2 word is not a residue");
      }
      if (publish !== PUBLISHED_CLUSTER_WORDS * PORT_PUBLISH_OPS || reads !== PUBLISHED_CLUSTER_WORDS * PORT_READ_OPS) {
        throw new Error("Level 2 publish drifted");
      }
      this.#publishOps = publish;
      this.#publishCrossings = PUBLISHED_CLUSTER_WORDS;
      this.#parentReadOps = reads;
      this.#parentReads = PUBLISHED_CLUSTER_WORDS;
      this.#committed = true;
      this.#trace.push("commit");
      if (this.#trace.join(",") !== LEVEL2_ORDER.join(",")) {
        throw new Error(`Level 2 order drifted: ${this.#trace.join(",")}`);
      }
    }
    return {
      level: 2,
      ports: [this.#published[0]!, this.#published[1]!, this.#published[2]!, this.#published[3]!],
      edges: [this.#published[4]!, this.#published[5]!, this.#published[6]!, this.#published[7]!, this.#published[8]!, this.#published[9]!],
      outcome: this.#published[10]!,
    };
  }

  accept(edge: number, residue: number): void {
    if (!this.#committed) throw new Error("a parent accept waits until the Level 2 unit has committed");
    if (!Number.isInteger(edge) || edge < 0 || edge >= 6) throw new Error("Level 2 accept edge is outside the six edges");
    if (!Number.isInteger(residue) || residue < 0 || residue >= MODULUS) throw new Error("Level 2 accept residue is outside 0..65535");
    this.#external.push(residue);
  }

  fold(): number {
    if (this.#external.length !== 0) throw new Error("Level 3 is not built, so a Level 2 unit has no parent residues to fold");
    throw new Error("Level 3 is not built, so the Level 2 unit does not fold");
  }

  accounting(): UnitAccounting {
    let total = blankAccounting();
    for (const child of this.#children) total = addAccounting(total, child.accounting());
    return addAccounting(total, {
      ...blankAccounting(),
      routeOps: this.#routeOps,
      directedMessages: this.#directedMessages,
      featureCrossingOps: this.#featureCrossingOps,
      featureCrossings: this.#featureCrossings,
      publishOps: this.#publishOps,
      publishCrossings: this.#publishCrossings,
      parentReadOps: this.#parentReadOps,
      parentReads: this.#parentReads,
      aggregationOps: this.#aggregationOps,
      aggregations: this.#aggregations,
    });
  }

  executionTrace(): readonly string[] {
    return this.#trace;
  }
}

export type FlatSupercluster = {
  readonly trace: readonly string[];
  readonly clusterViews: readonly AggregateResult[];
  readonly level2: AggregateResult;
  readonly routeOps: number;
  readonly directedMessages: number;
  readonly intraRouteOps: number;
  readonly intraMessages: number;
  readonly interRouteOps: number;
  readonly interMessages: number;
  readonly deliveries: number;
};

export function expectedFlatTrace(): readonly string[] {
  const order: string[] = [];
  for (let cluster = 0; cluster < CHILD_COUNT; cluster += 1) {
    for (const step of FLAT_ORDER) order.push(`cluster-${cluster}-${step}`);
    for (let port = 0; port < PORT_COUNT; port += 1) order.push(`cluster-${cluster}-aggregate-port-${port}`);
    for (let edge = 0; edge < 6; edge += 1) order.push(`cluster-${cluster}-aggregate-edge-${edge}`);
    order.push(`cluster-${cluster}-aggregate-outcome`);
  }
  for (const bond of INTER_CLUSTER_BONDS) {
    order.push(`route-${bond.a}-${bond.b}-ab`);
    order.push(`route-${bond.a}-${bond.b}-ba`);
  }
  for (let port = 0; port < PORT_COUNT; port += 1) order.push(`aggregate-port-${port}`);
  for (let edge = 0; edge < 6; edge += 1) order.push(`aggregate-edge-${edge}`);
  order.push("aggregate-outcome");
  return order;
}

export function driveFlatSupercluster(
  cells: readonly Level0Cell[],
  messages: PortMessages,
): FlatSupercluster {
  if (cells.length !== CELL_COUNT) throw new Error("the flat driver addresses 16 Level 0 cells");
  if (messages.length !== CHILD_COUNT) throw new Error("the flat driver receives four child payloads");
  const trace: string[] = [];
  const clusterViews: AggregateResult[] = [];
  let intraRouteOps = 0;
  let intraMessages = 0;
  for (let cluster = 0; cluster < CHILD_COUNT; cluster += 1) {
    const group = [
      cells[cluster * CELLS_PER_CHILD]!,
      cells[cluster * CELLS_PER_CHILD + 1]!,
      cells[cluster * CELLS_PER_CHILD + 2]!,
      cells[cluster * CELLS_PER_CHILD + 3]!,
    ] as [Level0Cell, Level0Cell, Level0Cell, Level0Cell];
    const payload = messages[cluster]!;
    if (payload.length !== LEVEL2_PORT_WIDTH) throw new Error("flat child payload width drifted");
    const drive = driveFlat(group, childMessages(payload));
    for (const step of drive.trace) trace.push(`cluster-${cluster}-${step}`);
    intraRouteOps += drive.routeOps;
    intraMessages += drive.directedMessages;
    const committed = group.map((cell) => cell.commit());
    const view = aggregateCommitted({
      ports: committed.map((item) => item.outcome),
      edgePairs: FOUR_CELL.bonds.map((bond) => [committed[bond.a]!.edges[bond.aEdge]!, committed[bond.b]!.edges[bond.bEdge]!] as const),
    }, trace, `cluster-${cluster}-aggregate`);
    clusterViews.push(view);
  }
  let interRouteOps = 0;
  let interMessages = 0;
  let deliveries = 0;
  for (const bond of INTER_CLUSTER_BONDS) {
    for (const direction of ["ab", "ba"] as const) {
      interRouteOps += deliverInterCluster(clusterViews, bond, direction, (edge, residue) => {
        if (!Number.isInteger(edge) || edge < 0 || edge >= 6) throw new Error("flat delivery edge is outside the six edges");
        if (!Number.isInteger(residue) || residue < 0 || residue >= MODULUS) throw new Error("flat delivery residue is outside 0..65535");
        deliveries += 1;
      });
      interMessages += 1;
      trace.push(`route-${bond.a}-${bond.b}-${direction}`);
    }
  }
  const level2 = aggregateCommitted({
    ports: clusterViews.map((view) => view.outcome),
    edgePairs: INTER_CLUSTER_BONDS.map((bond) => [clusterViews[bond.a]!.edges[bond.aEdge]!, clusterViews[bond.b]!.edges[bond.bEdge]!] as const),
  }, trace, "aggregate");
  if (trace.join(",") !== expectedFlatTrace().join(",")) throw new Error("flat Level 2 order drifted");
  if (LEVEL1_PORT_WIDTH !== 4) throw new Error("Level 1 port width drifted");
  return {
    trace,
    clusterViews,
    level2,
    routeOps: intraRouteOps + interRouteOps,
    directedMessages: intraMessages + interMessages,
    intraRouteOps,
    intraMessages,
    interRouteOps,
    interMessages,
    deliveries,
  };
}

export function assertLevel2InterfaceShape(): void {
  const unit = Level2Supercluster.prototype;
  const load: TetrahedralUnit["load"] = unit.load;
  const step: TetrahedralUnit["step"] = unit.step;
  const accept: TetrahedralUnit["accept"] = unit.accept;
  const fold: TetrahedralUnit["fold"] = unit.fold;
  const accounting: TetrahedralUnit["accounting"] = unit.accounting;
  void load;
  void step;
  void accept;
  void fold;
  void accounting;
  if (PORT_COUNT !== 4 || CELL_COUNT !== 16) throw new Error("Level 2 width drifted");
}
