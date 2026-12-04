/**
 * Virtual Silicon V0.7. One tetrahedral interface at Level 0 and Level 1.
 * Software simulation only. No Level 2, no Level 3, no plant writes, no production RTL.
 * A parent reads committed ports and edge residues. It does not read a child's registers.
 */
import { EDGES, MODULUS, declaredCellCosts, step, type VertexFeatures, type VertexState } from "./cell";
import { FOUR_CELL, edgePayload, foldReceived, type Bond } from "./cluster-v04";
import { PROBE_VERIFY_OPS, RETRIEVE_OPS } from "./memory";

export const PORT_COUNT = 4;
export const EDGE_COUNT = 6;
export const CELL_COUNT = 4;
export const LEVEL0_PORT_WIDTH = 1;
export const LEVEL1_PORT_WIDTH = 4;

export const PORT_WRITE_LEDGER = ["read inbound word", "write destination port register"] as const;
export const PORT_PUBLISH_LEDGER = ["read private register", "write published register"] as const;
export const PORT_READ_LEDGER = ["read committed word", "check residue range"] as const;
export const ROUTE_LEDGER = [
  "read committed edge residue",
  "confirm source bond edge",
  "confirm destination bond edge",
  "write peer accept register",
] as const;
export const AGGREGATE_PORT_LEDGER = ["read child committed outcome", "mask residue", "write cluster port"] as const;
export const AGGREGATE_EDGE_LEDGER = [
  "read child A committed edge",
  "read child B committed edge",
  "add residues",
  "mask residue",
  "write cluster edge",
] as const;

export const PORT_WRITE_OPS = PORT_WRITE_LEDGER.length;
export const PORT_PUBLISH_OPS = PORT_PUBLISH_LEDGER.length;
export const PORT_READ_OPS = PORT_READ_LEDGER.length;
export const ROUTE_OPS = ROUTE_LEDGER.length;
export const AGGREGATE_PORT_OPS = AGGREGATE_PORT_LEDGER.length;
export const AGGREGATE_EDGE_OPS = AGGREGATE_EDGE_LEDGER.length;
export const AGGREGATE_OUTCOME_OPS = 1 + PORT_COUNT * 2 + EDGE_COUNT * 2;
export const WITNESS_COMPARE_OPS = 9;
export const INTERFACE_COMPARE_OPS = PORT_COUNT + EDGE_COUNT + 1;
export const PUBLISHED_CELL_WORDS = PORT_COUNT + EDGE_COUNT;
export const PUBLISHED_CLUSTER_WORDS = PORT_COUNT + EDGE_COUNT + 1;

export const LEVEL0_PORT_BACKING = "Port i is the cell's vertex register S_i. The four face registers are not on the interface.";
export const LEVEL0_EDGE_BACKING = "Edge k is the residue (S_u + S_v) mod 65536 for undirected edge k. The V0 step already counts that add and mask.";

export const FLAT_BOND_RULE =
  "The flat driver addresses four Level 0 units and no Level 1 unit. After every cell has loaded, stepped, and committed, the driver routes the six V0.4 bonds itself, in bond-list order. On each bond the lower cell index sends first and the higher cell index sends second. A send reads the source's committed edge residue and calls accept on the destination. The driver does not read vertex registers, face registers, or a child's private fields. After the twelve directed deliveries, the driver folds each cell in index order. That is the same bond function the Level 1 unit runs inside step.";

export const HIERARCHICAL_DRIVER_RULE =
  "The parent driver of the hierarchical arm calls load, step, and commit on one Level 1 unit. It does not call accept, fold, accounting, or any child. Load, step, and commit are the whole address path.";

export const LEVEL1_ORDER = [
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
  "fold-0",
  "fold-1",
  "fold-2",
  "fold-3",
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

export const FLAT_ORDER = [
  "load-0",
  "step-0",
  "commit-0",
  "load-1",
  "step-1",
  "commit-1",
  "load-2",
  "step-2",
  "commit-2",
  "load-3",
  "step-3",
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
  "fold-0",
  "fold-1",
  "fold-2",
  "fold-3",
] as const;

export type PortMessages = readonly [
  readonly number[],
  readonly number[],
  readonly number[],
  readonly number[],
];

export type ResidueQuad = readonly [number, number, number, number];
export type ResidueHex = readonly [number, number, number, number, number, number];

export type CommittedView = {
  readonly level: 0 | 1;
  readonly ports: ResidueQuad;
  readonly edges: ResidueHex;
  readonly outcome: number;
};

export type UnitAccounting = {
  readonly vertexOps: number;
  readonly faceOps: number;
  readonly outcomeOps: number;
  readonly localCommunicationOps: number;
  readonly routeOps: number;
  readonly directedMessages: number;
  readonly featureCrossingOps: number;
  readonly featureCrossings: number;
  readonly publishOps: number;
  readonly publishCrossings: number;
  readonly parentReadOps: number;
  readonly parentReads: number;
  readonly aggregationOps: number;
  readonly aggregations: number;
  readonly acceptedResidues: number;
  readonly probeOps: number;
  readonly verifyOps: number;
  readonly scpStubOps: number;
};

export type Witness = {
  readonly state: VertexState;
  readonly faces: VertexState;
  readonly outcome: number;
};

export interface TetrahedralUnit {
  readonly level: 0 | 1;
  readonly portCount: 4;
  readonly edgeCount: 6;
  load(messages: PortMessages): void;
  step(): void;
  commit(): CommittedView;
  accept(edge: number, residue: number): void;
  fold(): number;
  accounting(): UnitAccounting;
}

const INTERFACE_KEYS = new Set([
  "level",
  "portCount",
  "edgeCount",
  "load",
  "step",
  "commit",
  "accept",
  "fold",
  "accounting",
]);

export function interLevelMessages(costs: UnitAccounting): number {
  return costs.featureCrossings + costs.publishCrossings + costs.parentReads + costs.directedMessages + costs.aggregations;
}

export function interLevelOps(costs: UnitAccounting): number {
  return costs.featureCrossingOps + costs.publishOps + costs.parentReadOps + costs.routeOps + costs.aggregationOps;
}

export function totalFromAccounting(costs: UnitAccounting): number {
  return costs.vertexOps
    + costs.faceOps
    + costs.outcomeOps
    + costs.localCommunicationOps
    + interLevelOps(costs)
    + costs.probeOps
    + costs.verifyOps
    + costs.scpStubOps;
}

function emptyAccounting(): UnitAccounting {
  return {
    vertexOps: 0,
    faceOps: 0,
    outcomeOps: 0,
    localCommunicationOps: 0,
    routeOps: 0,
    directedMessages: 0,
    featureCrossingOps: 0,
    featureCrossings: 0,
    publishOps: 0,
    publishCrossings: 0,
    parentReadOps: 0,
    parentReads: 0,
    aggregationOps: 0,
    aggregations: 0,
    acceptedResidues: 0,
    probeOps: 0,
    verifyOps: 0,
    scpStubOps: 0,
  };
}

function addAccounting(left: UnitAccounting, right: UnitAccounting): UnitAccounting {
  return {
    vertexOps: left.vertexOps + right.vertexOps,
    faceOps: left.faceOps + right.faceOps,
    outcomeOps: left.outcomeOps + right.outcomeOps,
    localCommunicationOps: left.localCommunicationOps + right.localCommunicationOps,
    routeOps: left.routeOps + right.routeOps,
    directedMessages: left.directedMessages + right.directedMessages,
    featureCrossingOps: left.featureCrossingOps + right.featureCrossingOps,
    featureCrossings: left.featureCrossings + right.featureCrossings,
    publishOps: left.publishOps + right.publishOps,
    publishCrossings: left.publishCrossings + right.publishCrossings,
    parentReadOps: left.parentReadOps + right.parentReadOps,
    parentReads: left.parentReads + right.parentReads,
    aggregationOps: left.aggregationOps + right.aggregationOps,
    aggregations: left.aggregations + right.aggregations,
    acceptedResidues: left.acceptedResidues + right.acceptedResidues,
    probeOps: left.probeOps + right.probeOps,
    verifyOps: left.verifyOps + right.verifyOps,
    scpStubOps: left.scpStubOps + right.scpStubOps,
  };
}

function quad(values: readonly number[]): ResidueQuad {
  if (values.length !== 4) throw new Error("a port vector has four residues");
  return [values[0]!, values[1]!, values[2]!, values[3]!];
}

function hex(values: readonly number[]): ResidueHex {
  if (values.length !== 6) throw new Error("an edge vector has six residues");
  return [values[0]!, values[1]!, values[2]!, values[3]!, values[4]!, values[5]!];
}

function assertResidue(value: number): void {
  if (!Number.isInteger(value) || value < 0 || value >= MODULUS) throw new Error("residue is outside 0..65535");
}

export function sealChild(cell: Level0Cell): TetrahedralUnit {
  return new Proxy(cell, {
    get(target, prop, receiver) {
      if (typeof prop !== "string" || !INTERFACE_KEYS.has(prop)) {
        throw new Error(`child internal state is not readable: ${String(prop)}`);
      }
      const value = Reflect.get(target, prop, receiver) as unknown;
      return typeof value === "function" ? (value as (...args: never) => unknown).bind(target) : value;
    },
  }) as TetrahedralUnit;
}

export class Level0Cell implements TetrahedralUnit {
  readonly level = 0 as const;
  readonly portCount = 4 as const;
  readonly edgeCount = 6 as const;

  #features: VertexFeatures | null = null;
  #state: VertexState | null = null;
  #faces: VertexState | null = null;
  #edges: ResidueHex | null = null;
  #localOutcome: number | null = null;
  #folded: number | null = null;
  #publishedPorts: number[] = [];
  #publishedEdges: number[] = [];
  #accepted: number[] = [];
  #acceptedEdges: number[] = [];
  #trace: string[] = [];
  #featureCrossingOps = 0;
  #featureCrossings = 0;
  #publishOps = 0;
  #publishCrossings = 0;
  #vertexOps = 0;
  #faceOps = 0;
  #outcomeOps = 0;
  #localCommunicationOps = 0;
  #published = false;

  load(messages: PortMessages): void {
    if (this.#features) throw new Error("a Level 0 cell loads once");
    if (messages.length !== PORT_COUNT) throw new Error("a cell has four ports");
    const words: number[] = [];
    let ops = 0;
    for (const message of messages) {
      if (message.length !== LEVEL0_PORT_WIDTH) throw new Error("a Level 0 port carries one feature word");
      const inbound = message[0]!;
      ops += 1;
      words.push(inbound);
      ops += 1;
    }
    if (ops !== PORT_COUNT * PORT_WRITE_OPS) throw new Error("Level 0 feature crossing drifted");
    this.#featureCrossingOps = ops;
    this.#featureCrossings = PORT_COUNT;
    this.#features = quad(words);
    this.#trace.push("load");
  }

  step(): void {
    if (!this.#features || this.#state) throw new Error("step requires one load and runs once");
    const computed = step(this.#features);
    const edges = EDGES.map((_, index) => edgePayload(computed.state, index));
    this.#state = computed.state;
    this.#faces = computed.faces;
    this.#localOutcome = computed.outcome;
    this.#edges = hex(edges);
    this.#vertexOps = computed.vertexOps;
    this.#faceOps = computed.faceOps;
    this.#outcomeOps = computed.outcomeOps;
    this.#localCommunicationOps = computed.communicationOps;
    this.#trace.push("step");
  }

  commit(): CommittedView {
    if (!this.#state || !this.#edges || this.#localOutcome === null) throw new Error("commit requires a step");
    if (!this.#published) {
      let ops = 0;
      for (const value of this.#state) {
        const read = value;
        ops += 1;
        this.#publishedPorts.push(read);
        ops += 1;
      }
      for (const value of this.#edges) {
        const read = value;
        ops += 1;
        this.#publishedEdges.push(read);
        ops += 1;
      }
      if (ops !== PUBLISHED_CELL_WORDS * PORT_PUBLISH_OPS || this.#publishedPorts.length !== 4 || this.#publishedEdges.length !== 6) {
        throw new Error("Level 0 publish drifted");
      }
      this.#publishOps = ops;
      this.#publishCrossings = PUBLISHED_CELL_WORDS;
      this.#published = true;
      this.#trace.push("commit");
    }
    return {
      level: 0,
      ports: quad(this.#publishedPorts),
      edges: hex(this.#publishedEdges),
      outcome: this.#folded ?? this.#localOutcome,
    };
  }

  accept(edge: number, residue: number): void {
    if (!this.#published || this.#folded !== null) throw new Error("accept is legal only after commit and before fold");
    if (!Number.isInteger(edge) || edge < 0 || edge >= EDGE_COUNT) throw new Error("accept edge is outside the six edges");
    assertResidue(residue);
    this.#accepted.push(residue);
    this.#acceptedEdges.push(edge);
    this.#trace.push("accept");
  }

  fold(): number {
    if (!this.#published || this.#localOutcome === null || this.#folded !== null) throw new Error("fold requires one commit");
    const folded = foldReceived(this.#localOutcome, this.#accepted);
    if (folded.ops !== this.#accepted.length * 2) throw new Error("received fold ledger drifted");
    this.#outcomeOps += folded.ops;
    this.#folded = folded.outcome;
    this.#trace.push("fold");
    return folded.outcome;
  }

  accounting(): UnitAccounting {
    return {
      ...emptyAccounting(),
      vertexOps: this.#vertexOps,
      faceOps: this.#faceOps,
      outcomeOps: this.#outcomeOps,
      localCommunicationOps: this.#localCommunicationOps,
      featureCrossingOps: this.#featureCrossingOps,
      featureCrossings: this.#featureCrossings,
      publishOps: this.#publishOps,
      publishCrossings: this.#publishCrossings,
      acceptedResidues: this.#accepted.length,
    };
  }

  witness(): Witness {
    if (!this.#state || !this.#faces || this.#folded === null) throw new Error("witness is available after fold");
    return { state: this.#state, faces: this.#faces, outcome: this.#folded };
  }

  executionTrace(): readonly string[] {
    return this.#trace;
  }

  acceptedEdges(): readonly number[] {
    return this.#acceptedEdges;
  }
}

type ChildQuad = readonly [TetrahedralUnit, TetrahedralUnit, TetrahedralUnit, TetrahedralUnit];

export class Level1Cluster implements TetrahedralUnit {
  readonly level = 1 as const;
  readonly portCount = 4 as const;
  readonly edgeCount = 6 as const;

  readonly #children: ChildQuad;
  #trace: string[] = [];
  #ports: ResidueQuad | null = null;
  #edges: ResidueHex | null = null;
  #outcome: number | null = null;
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

  constructor(children: readonly [Level0Cell, Level0Cell, Level0Cell, Level0Cell]) {
    if (children.length !== CELL_COUNT || new Set(children).size !== CELL_COUNT) throw new Error("a Level 1 unit wraps four distinct cells");
    this.#children = [sealChild(children[0]), sealChild(children[1]), sealChild(children[2]), sealChild(children[3])];
  }

  load(messages: PortMessages): void {
    if (this.#loaded) throw new Error("a Level 1 unit loads once");
    if (messages.length !== PORT_COUNT) throw new Error("a cluster has four ports");
    this.#trace.push("load");
    let ops = 0;
    for (let port = 0; port < PORT_COUNT; port += 1) {
      const message = messages[port]!;
      if (message.length !== LEVEL1_PORT_WIDTH) throw new Error("a Level 1 port carries four child feature words");
      const words: number[] = [];
      for (const inbound of message) {
        const read = inbound;
        ops += 1;
        words.push(read);
        ops += 1;
      }
      this.#trace.push(`forward-${port}`);
      this.#children[port]!.load([ [words[0]!], [words[1]!], [words[2]!], [words[3]!] ]);
    }
    if (ops !== CELL_COUNT * LEVEL1_PORT_WIDTH * PORT_WRITE_OPS) throw new Error("Level 1 feature crossing drifted");
    this.#featureCrossingOps = ops;
    this.#featureCrossings = CELL_COUNT * LEVEL1_PORT_WIDTH;
    this.#loaded = true;
  }

  step(): void {
    if (!this.#loaded || this.#stepped) throw new Error("step requires one load and runs once");
    for (let cell = 0; cell < CELL_COUNT; cell += 1) {
      this.#children[cell]!.step();
      this.#trace.push(`step-${cell}`);
    }
    const views: CommittedView[] = [];
    for (let cell = 0; cell < CELL_COUNT; cell += 1) {
      views.push(this.#children[cell]!.commit());
      this.#trace.push(`commit-${cell}`);
    }
    for (const bond of FOUR_CELL.bonds) {
      this.#route(views, bond, "ab");
      this.#route(views, bond, "ba");
    }
    const folded: number[] = [];
    for (let cell = 0; cell < CELL_COUNT; cell += 1) {
      folded.push(this.#children[cell]!.fold());
      this.#trace.push(`fold-${cell}`);
    }
    const ports: number[] = [];
    let aggregationOps = 0;
    for (let cell = 0; cell < CELL_COUNT; cell += 1) {
      const read = folded[cell]!;
      aggregationOps += 1;
      const masked = read & (MODULUS - 1);
      aggregationOps += 1;
      ports.push(masked);
      aggregationOps += 1;
      this.#trace.push(`aggregate-port-${cell}`);
    }
    const edges: number[] = [];
    FOUR_CELL.bonds.forEach((bond, index) => {
      const left = views[bond.a]!.edges[bond.aEdge]!;
      aggregationOps += 1;
      const right = views[bond.b]!.edges[bond.bEdge]!;
      aggregationOps += 1;
      const sum = left + right;
      aggregationOps += 1;
      const masked = sum & (MODULUS - 1);
      aggregationOps += 1;
      edges.push(masked);
      aggregationOps += 1;
      this.#trace.push(`aggregate-edge-${index}`);
    });
    let outcome = 0;
    aggregationOps += 1;
    for (const port of ports) {
      outcome = (outcome + port) & (MODULUS - 1);
      aggregationOps += 2;
    }
    for (const edge of edges) {
      outcome = (outcome + edge) & (MODULUS - 1);
      aggregationOps += 2;
    }
    this.#trace.push("aggregate-outcome");
    const expectedAggregation = CELL_COUNT * AGGREGATE_PORT_OPS + FOUR_CELL.bonds.length * AGGREGATE_EDGE_OPS + AGGREGATE_OUTCOME_OPS;
    if (aggregationOps !== expectedAggregation) throw new Error("cluster aggregation drifted");
    this.#aggregationOps = aggregationOps;
    this.#aggregations = CELL_COUNT + FOUR_CELL.bonds.length + 1;
    this.#ports = quad(ports);
    this.#edges = hex(edges);
    this.#outcome = outcome;
    this.#stepped = true;
  }

  #route(views: readonly CommittedView[], bond: Bond, direction: "ab" | "ba"): void {
    const forward = direction === "ab";
    const sourceIndex = forward ? bond.a : bond.b;
    const destIndex = forward ? bond.b : bond.a;
    const sourceEdge = forward ? bond.aEdge : bond.bEdge;
    const destEdge = forward ? bond.bEdge : bond.aEdge;
    let ops = 0;
    const residue = views[sourceIndex]!.edges[sourceEdge]!;
    ops += 1;
    const sourceOk = sourceEdge === (forward ? bond.aEdge : bond.bEdge);
    ops += 1;
    const destOk = destEdge === (forward ? bond.bEdge : bond.aEdge) && destEdge >= 0 && destEdge < EDGE_COUNT;
    ops += 1;
    if (!sourceOk || !destOk) throw new Error("declared bond edge mismatch");
    assertResidue(residue);
    this.#children[destIndex]!.accept(destEdge, residue);
    ops += 1;
    if (ops !== ROUTE_OPS) throw new Error("route ledger drifted");
    this.#routeOps += ops;
    this.#directedMessages += 1;
    this.#trace.push(`route-${bond.a}-${bond.b}-${direction}`);
  }

  commit(): CommittedView {
    if (!this.#ports || !this.#edges || this.#outcome === null) throw new Error("commit requires a step");
    if (!this.#committed) {
      const words = [...this.#ports, ...this.#edges, this.#outcome];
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
        if (!legal) throw new Error("published cluster word is not a residue");
      }
      if (publish !== PUBLISHED_CLUSTER_WORDS * PORT_PUBLISH_OPS || reads !== PUBLISHED_CLUSTER_WORDS * PORT_READ_OPS) {
        throw new Error("Level 1 publish drifted");
      }
      this.#publishOps = publish;
      this.#publishCrossings = PUBLISHED_CLUSTER_WORDS;
      this.#parentReadOps = reads;
      this.#parentReads = PUBLISHED_CLUSTER_WORDS;
      this.#committed = true;
      this.#trace.push("commit");
      if (this.#trace.join(",") !== LEVEL1_ORDER.join(",")) {
        throw new Error(`Level 1 order drifted: ${this.#trace.join(",")}`);
      }
    }
    return {
      level: 1,
      ports: quad(this.#published.slice(0, 4)),
      edges: hex(this.#published.slice(4, 10)),
      outcome: this.#published[10]!,
    };
  }

  accept(edge: number, residue: number): void {
    if (!this.#committed) throw new Error("a parent accept waits until the Level 1 unit has committed");
    if (!Number.isInteger(edge) || edge < 0 || edge >= EDGE_COUNT) throw new Error("cluster accept edge is outside the six edges");
    assertResidue(residue);
    this.#external.push(residue);
  }

  fold(): number {
    if (this.#external.length !== 0) throw new Error("Level 2 is not built, so a Level 1 unit has no parent residues to fold");
    throw new Error("the V0.7 parent does not fold the Level 1 unit");
  }

  accounting(): UnitAccounting {
    let total = emptyAccounting();
    for (const child of this.#children) total = addAccounting(total, child.accounting());
    return addAccounting(total, {
      ...emptyAccounting(),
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

export type FlatDrive = {
  readonly trace: readonly string[];
  readonly views: readonly CommittedView[];
  readonly routeOps: number;
  readonly directedMessages: number;
};

export function driveFlat(cells: readonly [TetrahedralUnit, TetrahedralUnit, TetrahedralUnit, TetrahedralUnit], messages: PortMessages): FlatDrive {
  const trace: string[] = [];
  const views: CommittedView[] = [];
  for (let index = 0; index < CELL_COUNT; index += 1) {
    const cell = cells[index]!;
    if (cell.level !== 0) throw new Error("the flat driver addresses Level 0 cells");
    const words = messages[index]!;
    if (words.length !== LEVEL1_PORT_WIDTH) throw new Error("the flat driver unpacks one child feature tuple per cell");
    cell.load([[words[0]!], [words[1]!], [words[2]!], [words[3]!]]);
    trace.push(`load-${index}`);
    cell.step();
    trace.push(`step-${index}`);
    views.push(cell.commit());
    trace.push(`commit-${index}`);
  }
  let routeOps = 0;
  let directedMessages = 0;
  for (const bond of FOUR_CELL.bonds) {
    routeOps += deliver(views, cells, bond, "ab");
    directedMessages += 1;
    trace.push(`route-${bond.a}-${bond.b}-ab`);
    routeOps += deliver(views, cells, bond, "ba");
    directedMessages += 1;
    trace.push(`route-${bond.a}-${bond.b}-ba`);
  }
  for (let index = 0; index < CELL_COUNT; index += 1) {
    cells[index]!.fold();
    trace.push(`fold-${index}`);
  }
  if (trace.join(",") !== FLAT_ORDER.join(",")) throw new Error("flat order drifted");
  if (routeOps !== FOUR_CELL.bonds.length * 2 * ROUTE_OPS) throw new Error("flat route cost drifted");
  return { trace, views, routeOps, directedMessages };
}

function deliver(
  views: readonly CommittedView[],
  cells: readonly TetrahedralUnit[],
  bond: Bond,
  direction: "ab" | "ba",
): number {
  const forward = direction === "ab";
  const sourceIndex = forward ? bond.a : bond.b;
  const destIndex = forward ? bond.b : bond.a;
  const sourceEdge = forward ? bond.aEdge : bond.bEdge;
  const destEdge = forward ? bond.bEdge : bond.aEdge;
  let ops = 0;
  const residue = views[sourceIndex]!.edges[sourceEdge]!;
  ops += 1;
  const sourceOk = sourceEdge === (forward ? bond.aEdge : bond.bEdge);
  ops += 1;
  const destOk = destEdge >= 0 && destEdge < EDGE_COUNT && destEdge === (forward ? bond.bEdge : bond.aEdge);
  ops += 1;
  if (!sourceOk || !destOk) throw new Error("flat driver bond edge mismatch");
  assertResidue(residue);
  cells[destIndex]!.accept(destEdge, residue);
  ops += 1;
  if (ops !== ROUTE_OPS) throw new Error("flat route ledger drifted");
  return ops;
}

export function driveLevel1(unit: TetrahedralUnit, messages: PortMessages): CommittedView {
  if (unit.level !== 1) throw new Error("the hierarchical parent addresses a Level 1 unit");
  unit.load(messages);
  unit.step();
  return unit.commit();
}

export function clusterBacking() {
  const ports = [0, 1, 2, 3].map((cell) => ({
    port: cell,
    backing: `child ${cell} committed folded outcome`,
    internal_state: "the outcome register fold() returns after the received-residue fold",
  }));
  const edges = FOUR_CELL.bonds.map((bond, index) => ({
    edge: index,
    bond: `${bond.a}-${bond.b}`,
    child_a_edge: bond.aEdge,
    child_b_edge: bond.bEdge,
    backing: `child ${bond.a} committed edge ${bond.aEdge} plus child ${bond.b} committed edge ${bond.bEdge}, modulo 65536`,
    internal_state: "the two committed Level 0 edge residues on that bond, not the vertex registers",
  }));
  return { ports, edges };
}

export function assertTetrahedralContract(): void {
  if (PORT_WRITE_OPS !== 2 || PORT_PUBLISH_OPS !== 2 || PORT_READ_OPS !== 2 || ROUTE_OPS !== 4) {
    throw new Error("interface ledger length drifted");
  }
  if (AGGREGATE_PORT_OPS !== 3 || AGGREGATE_EDGE_OPS !== 5 || AGGREGATE_OUTCOME_OPS !== 21) {
    throw new Error("aggregation ledger length drifted");
  }
  if (WITNESS_COMPARE_OPS !== 9 || INTERFACE_COMPARE_OPS !== 11) throw new Error("compare ledger drifted");
  if (FOUR_CELL.cells !== 4 || FOUR_CELL.bonds.length !== 6) throw new Error("Level 1 is the V0.4 four-cell cluster");
  const pairs = FOUR_CELL.bonds.map((bond) => `${bond.a}-${bond.b}`).join(",");
  if (pairs !== "0-1,0-2,0-3,1-2,1-3,2-3") throw new Error("bond list drifted");
  FOUR_CELL.bonds.forEach((bond, index) => {
    const edge = EDGES[index];
    if (!edge || edge[0] !== bond.a || edge[1] !== bond.b) throw new Error("bond order drifted from the six cell edges");
  });
  const cell = declaredCellCosts();
  if (cell.vertexOps !== 136 || cell.faceOps !== 72 || cell.outcomeOps !== 21 || cell.communicationOps !== 12) {
    throw new Error("V0 cell ledger drifted");
  }
  const probe = new Level0Cell();
  const sealed = sealChild(probe);
  for (const key of ["witness", "executionTrace", "state", "faces"]) {
    let threw = false;
    try {
      void (sealed as unknown as Record<string, unknown>)[key];
    } catch {
      threw = true;
    }
    if (!threw) throw new Error(`sealed child exposed ${key}`);
  }
  if (probe.level !== 0 || sealed.level !== 0 || sealed.portCount !== 4 || sealed.edgeCount !== 6) {
    throw new Error("sealed child dropped the interface");
  }
}

export type DeclaredArm = UnitAccounting & {
  readonly totalOps: number;
  readonly interLevelMessages: number;
  readonly interLevelOps: number;
};

function finishDeclared(costs: UnitAccounting): DeclaredArm {
  return { ...costs, totalOps: totalFromAccounting(costs), interLevelMessages: interLevelMessages(costs), interLevelOps: interLevelOps(costs) };
}

export function declaredTaskLedger(): {
  readonly flat: DeclaredArm;
  readonly hierarchical: DeclaredArm;
  readonly boundNumerator: number;
  readonly boundDenominator: number;
} {
  assertTetrahedralContract();
  const cell = declaredCellCosts();
  const cells = CELL_COUNT;
  const bonds = FOUR_CELL.bonds.length;
  const directed = bonds * 2;
  const shared: UnitAccounting = {
    ...emptyAccounting(),
    vertexOps: cells * cell.vertexOps,
    faceOps: cells * cell.faceOps,
    outcomeOps: cells * (cell.outcomeOps + 3 * 2),
    localCommunicationOps: cells * cell.communicationOps,
    routeOps: directed * ROUTE_OPS,
    directedMessages: directed,
    featureCrossingOps: cells * LEVEL0_PORT_WIDTH * PORT_COUNT * PORT_WRITE_OPS,
    featureCrossings: cells * PORT_COUNT,
    publishOps: cells * PUBLISHED_CELL_WORDS * PORT_PUBLISH_OPS,
    publishCrossings: cells * PUBLISHED_CELL_WORDS,
    probeOps: cells * (RETRIEVE_OPS + PROBE_VERIFY_OPS),
  };
  const flat = finishDeclared(shared);
  const hierarchical = finishDeclared(addAccounting(shared, {
    ...emptyAccounting(),
    featureCrossingOps: cells * LEVEL1_PORT_WIDTH * PORT_WRITE_OPS,
    featureCrossings: cells * LEVEL1_PORT_WIDTH,
    publishOps: PUBLISHED_CLUSTER_WORDS * PORT_PUBLISH_OPS,
    publishCrossings: PUBLISHED_CLUSTER_WORDS,
    parentReadOps: PUBLISHED_CLUSTER_WORDS * PORT_READ_OPS,
    parentReads: PUBLISHED_CLUSTER_WORDS,
    aggregationOps: cells * AGGREGATE_PORT_OPS + bonds * AGGREGATE_EDGE_OPS + AGGREGATE_OUTCOME_OPS,
    aggregations: cells + bonds + 1,
    verifyOps: cells * WITNESS_COMPARE_OPS + INTERFACE_COMPARE_OPS,
  }));
  const divisor = gcd(hierarchical.totalOps, flat.totalOps);
  return {
    flat,
    hierarchical,
    boundNumerator: hierarchical.totalOps / divisor,
    boundDenominator: flat.totalOps / divisor,
  };
}

function gcd(left: number, right: number): number {
  let a = left;
  let b = right;
  while (b !== 0) {
    const next = a % b;
    a = b;
    b = next;
  }
  return a;
}
