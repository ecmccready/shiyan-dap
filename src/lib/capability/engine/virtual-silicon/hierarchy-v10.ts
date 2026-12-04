/**
 * Virtual Silicon V1.0 Level 1 and Level 2 units.
 * Same four ports, six edges, and load, step, commit, accept, fold, accounting as V0.7 through V0.9, with the V0.9
 * commit-in-place ledger. Each Level 1 child owns a persistent `.self()` record store; the Level 2 parent owns a
 * persistent composite store keyed by the four child record handles (recursive reuse across scales).
 * Level 0 is the frozen V0.7 Level0Cell. No new architectural level. This module does not modify V0 through V0.9.
 */
import { MODULUS } from "./cell";
import { FOUR_CELL } from "./cluster-v04";
import { addAccounting, aggregateCommitted, blankAccounting, type AggregateResult } from "./accounting-v08";
import { CELL_COUNT, CELLS_PER_CHILD, CHILD_COUNT, LEVEL2_PORT_WIDTH, childMessages } from "./cluster-v08";
import { INTER_CLUSTER_BONDS, deliverInterCluster } from "./routing-v08";
import {
  LEVEL1_PORT_WIDTH,
  PORT_COUNT,
  PORT_PUBLISH_OPS,
  PORT_READ_OPS,
  PORT_WRITE_OPS,
  PUBLISHED_CLUSTER_WORDS,
  Level0Cell,
  sealChild,
  type CommittedView,
  type PortMessages,
  type ResidueHex,
  type ResidueQuad,
  type TetrahedralUnit,
  type UnitAccounting,
} from "./tetrahedral-unit-v07";
import { CONDITION_KEY, CURRENT_GENERATION, type CellRecord, type SelfEntry } from "./self-memory-v09";
import { ACTIONS, CONTROL_OPS_PER_CHILD, COMMIT_FLAG_OPS, type Action, type AuditWitness, type L1Path, type UnitOptions } from "./hierarchy-v09";
import type { CompositeStore, PersistentSelfStore, RecordV10 } from "./persistent-memory-v10";

const V10_CHILD_KEYS = new Set(["level", "portCount", "edgeCount", "load", "step", "commit", "accept", "fold", "accounting", "configure", "handle"]);

export function sealV10Child(unit: Level1ClusterV10): Level1ClusterV10 {
  return new Proxy(unit, {
    get(target, prop, receiver) {
      if (typeof prop !== "string" || !V10_CHILD_KEYS.has(prop)) {
        throw new Error(`child internal state is not readable: ${String(prop)}`);
      }
      const value = Reflect.get(target, prop, receiver) as unknown;
      return typeof value === "function" ? (value as (...args: never) => unknown).bind(target) : value;
    },
  });
}

function commitLedger(options: UnitOptions, words: readonly number[]): {
  readonly publishOps: number;
  readonly publishCrossings: number;
  readonly parentReadOps: number;
  readonly parentReads: number;
} {
  if (words.length !== PUBLISHED_CLUSTER_WORDS) throw new Error("a committed view has 11 words");
  if (options.commitInPlace) {
    let ops = 0;
    ops += COMMIT_FLAG_OPS;
    return { publishOps: ops, publishCrossings: 1, parentReadOps: 0, parentReads: 0 };
  }
  let publish = 0;
  const published: number[] = [];
  for (const value of words) {
    const read = value;
    publish += 1;
    published.push(read);
    publish += 1;
  }
  let reads = 0;
  for (const value of published) {
    const read = value;
    reads += 1;
    const legal = Number.isInteger(read) && read >= 0 && read < MODULUS;
    reads += 1;
    if (!legal) throw new Error("published word is not a residue");
  }
  if (publish !== PUBLISHED_CLUSTER_WORDS * PORT_PUBLISH_OPS || reads !== PUBLISHED_CLUSTER_WORDS * PORT_READ_OPS) {
    throw new Error("publish ledger drifted");
  }
  return { publishOps: publish, publishCrossings: PUBLISHED_CLUSTER_WORDS, parentReadOps: reads, parentReads: PUBLISHED_CLUSTER_WORDS };
}

type CellQuad = readonly [Level0Cell, Level0Cell, Level0Cell, Level0Cell];

export class Level1ClusterV10 implements TetrahedralUnit {
  readonly level = 1 as const;
  readonly portCount = 4 as const;
  readonly edgeCount = 6 as const;

  readonly #raw: CellQuad;
  readonly #cells: readonly [TetrahedralUnit, TetrahedralUnit, TetrahedralUnit, TetrahedralUnit];
  readonly #options: UnitOptions;
  readonly #memory: PersistentSelfStore | null;
  readonly #defaultAction: Action;
  #action: Action | null = null;
  #inbound: number[] = [];
  #path: L1Path = "not-run";
  #hit: RecordV10 | null = null;
  #handle = 0;
  #views: CommittedView[] = [];
  #folded: number[] = [];
  #aggregate: AggregateResult | null = null;
  #external: number[] = [];
  #committed = false;
  #featureCrossingOps = 0;
  #featureCrossings = 0;
  #routeOps = 0;
  #directedMessages = 0;
  #aggregationOps = 0;
  #aggregations = 0;
  #publishOps = 0;
  #publishCrossings = 0;
  #parentReadOps = 0;
  #parentReads = 0;
  #controlOps = 0;

  constructor(cells: CellQuad, options: UnitOptions, memory: PersistentSelfStore | null, defaultAction: Action = "COMPUTE_ONLY") {
    if (cells.length !== CELLS_PER_CHILD || new Set(cells).size !== CELLS_PER_CHILD) throw new Error("a Level 1 unit wraps four distinct cells");
    this.#raw = cells;
    this.#cells = [sealChild(cells[0]), sealChild(cells[1]), sealChild(cells[2]), sealChild(cells[3])];
    this.#options = options;
    this.#memory = memory;
    this.#defaultAction = defaultAction;
  }

  /** Control port. The parent writes one word; the child reads it. */
  configure(action: Action): void {
    if (this.#action !== null) throw new Error("a Level 1 unit is configured once per task");
    if (!ACTIONS.includes(action)) throw new Error("undeclared action");
    let ops = 0;
    ops += 1;
    const read = action;
    ops += 1;
    this.#action = read;
    this.#controlOps = ops;
  }

  load(messages: PortMessages): void {
    if (this.#inbound.length !== 0) throw new Error("a Level 1 unit loads once");
    if (messages.length !== PORT_COUNT) throw new Error("a cluster has four ports");
    let ops = 0;
    const words: number[] = [];
    for (const message of messages) {
      if (message.length !== LEVEL1_PORT_WIDTH) throw new Error("a Level 1 port carries four child feature words");
      for (const inbound of message) {
        const read = inbound;
        ops += 1;
        words.push(read);
        ops += 1;
      }
    }
    if (ops !== CELLS_PER_CHILD * LEVEL1_PORT_WIDTH * PORT_WRITE_OPS) throw new Error("Level 1 feature crossing drifted");
    this.#featureCrossingOps = ops;
    this.#featureCrossings = CELLS_PER_CHILD * LEVEL1_PORT_WIDTH;
    this.#inbound = words;
    const action = this.#action ?? this.#defaultAction;
    this.#action = action;
    if (action === "REUSE_AND_RECORD" && this.#memory) {
      const found = this.#memory.lookup(words);
      if (found.kind === "hit") {
        this.#hit = found.record;
        this.#handle = found.handle;
        this.#path = "hit";
        return;
      }
      this.#path = found.kind === "rejected" ? "rejected-then-computed" : "computed";
    } else {
      this.#path = "computed";
    }
    for (let cell = 0; cell < CELLS_PER_CHILD; cell += 1) {
      this.#cells[cell]!.load([[words[cell * 4]!], [words[cell * 4 + 1]!], [words[cell * 4 + 2]!], [words[cell * 4 + 3]!]]);
    }
  }

  step(): void {
    if (this.#inbound.length === 0 || this.#aggregate) throw new Error("step requires one load and runs once");
    if (this.#path === "hit") {
      const entry = this.#hit!;
      this.#aggregate = { ports: entry.view.ports, edges: entry.view.edges, outcome: entry.view.outcome, ops: 0, aggregations: 0 };
      return;
    }
    for (const cell of this.#cells) cell.step();
    const views = this.#cells.map((cell) => cell.commit());
    for (const bond of FOUR_CELL.bonds) {
      for (const direction of ["ab", "ba"] as const) {
        const dest = direction === "ab" ? bond.b : bond.a;
        this.#routeOps += deliverInterCluster(views, bond, direction, (edge, residue) => this.#cells[dest]!.accept(edge, residue));
        this.#directedMessages += 1;
      }
    }
    this.#folded = this.#cells.map((cell) => cell.fold());
    const aggregate = aggregateCommitted({
      ports: this.#folded,
      edgePairs: FOUR_CELL.bonds.map((bond) => [views[bond.a]!.edges[bond.aEdge]!, views[bond.b]!.edges[bond.bEdge]!] as const),
    }, [], "aggregate");
    this.#views = views;
    this.#aggregate = aggregate;
    this.#aggregationOps = aggregate.ops;
    this.#aggregations = aggregate.aggregations;
  }

  commit(): CommittedView {
    const aggregate = this.#aggregate;
    if (!aggregate) throw new Error("commit requires a step");
    if (!this.#committed) {
      const ledger = commitLedger(this.#options, [...aggregate.ports, ...aggregate.edges, aggregate.outcome]);
      this.#publishOps = ledger.publishOps;
      this.#publishCrossings = ledger.publishCrossings;
      this.#parentReadOps = ledger.parentReadOps;
      this.#parentReads = ledger.parentReads;
      this.#committed = true;
      if (this.#path !== "hit" && this.#action === "REUSE_AND_RECORD" && this.#memory) this.#handle = this.#memory.write(this.#entry());
    }
    return { level: 1, ports: aggregate.ports, edges: aggregate.edges, outcome: aggregate.outcome };
  }

  #entry(): SelfEntry {
    const cells: CellRecord[] = this.#views.map((view, index) => ({
      state: view.ports,
      edges: view.edges,
      localOutcome: view.outcome,
      foldedOutcome: this.#folded[index]!,
      total: (view.ports[0] + view.ports[1] + view.ports[2] + view.ports[3]) & (MODULUS - 1),
    }));
    const aggregate = this.#aggregate!;
    return {
      identity: [...this.#inbound],
      condition: [...CONDITION_KEY],
      generation: CURRENT_GENERATION,
      cells,
      view: { ports: aggregate.ports, edges: aggregate.edges, outcome: aggregate.outcome },
    };
  }

  /** Cross-scale proposal port: the handle of the record this child reused or wrote on this task, 0 when none. */
  handle(): number {
    if (!this.#committed) throw new Error("a handle is read after commit");
    return this.#handle;
  }

  accept(edge: number, residue: number): void {
    if (!this.#committed) throw new Error("a parent accept waits until the Level 1 unit has committed");
    if (!Number.isInteger(edge) || edge < 0 || edge >= 6) throw new Error("cluster accept edge is outside the six edges");
    if (!Number.isInteger(residue) || residue < 0 || residue >= MODULUS) throw new Error("cluster accept residue is outside 0..65535");
    this.#external.push(residue);
  }

  fold(): number {
    throw new Error("Level 2 does not fold a Level 1 unit, the same rule as V0.8");
  }

  accounting(): UnitAccounting {
    let total = blankAccounting();
    if (this.#path !== "hit") for (const cell of this.#cells) total = addAccounting(total, cell.accounting());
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

  /** Harness only. Level 0 accounting of this child, for the per-scale split. */
  cellAccounting(): UnitAccounting {
    let total = blankAccounting();
    if (this.#path !== "hit") for (const cell of this.#cells) total = addAccounting(total, cell.accounting());
    return total;
  }

  /** Harness only. Path taken on this task. */
  path(): L1Path {
    return this.#path;
  }

  controlOps(): number {
    return this.#controlOps;
  }

  /** Harness only. Cell words for the bit-exact audit. On a hit they come from the verified record and the face-sum identity. */
  auditWitnesses(): readonly AuditWitness[] {
    if (this.#path === "hit") {
      const entry = this.#hit!;
      return entry.cells.map((cell, index) => ({ state: cell.state, faces: entry.faces[index]!, outcome: cell.foldedOutcome }));
    }
    return this.#raw.map((cell) => cell.witness());
  }
}

export type Level2ViewV10 = {
  readonly level: 2;
  readonly ports: ResidueQuad;
  readonly edges: ResidueHex;
  readonly outcome: number;
};

export class Level2SuperclusterV10 {
  readonly level = 2 as const;
  readonly portCount = 4 as const;
  readonly edgeCount = 6 as const;

  readonly #children: readonly [Level1ClusterV10, Level1ClusterV10, Level1ClusterV10, Level1ClusterV10];
  readonly #options: UnitOptions;
  readonly #action: Action | null;
  readonly #composite: CompositeStore | null;
  #compositeHit = false;
  #aggregate: AggregateResult | null = null;
  #committed = false;
  #loaded = false;
  #external: number[] = [];
  #featureCrossingOps = 0;
  #featureCrossings = 0;
  #routeOps = 0;
  #directedMessages = 0;
  #aggregationOps = 0;
  #aggregations = 0;
  #publishOps = 0;
  #publishCrossings = 0;
  #parentReadOps = 0;
  #parentReads = 0;
  #controlOps = 0;

  /** action null: no controller, so no control word is sent and each child keeps its static default action. */
  constructor(children: readonly [Level1ClusterV10, Level1ClusterV10, Level1ClusterV10, Level1ClusterV10], options: UnitOptions, action: Action | null, composite: CompositeStore | null = null) {
    if (children.length !== CHILD_COUNT || new Set(children).size !== CHILD_COUNT) throw new Error("a Level 2 parent wraps four distinct Level 1 children");
    this.#children = [sealV10Child(children[0]), sealV10Child(children[1]), sealV10Child(children[2]), sealV10Child(children[3])];
    this.#options = options;
    this.#action = action;
    this.#composite = composite;
  }

  load(messages: PortMessages): void {
    if (this.#loaded) throw new Error("a Level 2 unit loads once");
    if (messages.length !== PORT_COUNT) throw new Error("a Level 2 unit has four ports");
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
      if (this.#action !== null) {
        this.#children[port]!.configure(this.#action);
        this.#controlOps += CONTROL_OPS_PER_CHILD;
      }
      this.#children[port]!.load(childMessages(forwarded));
    }
    if (ops !== CHILD_COUNT * LEVEL2_PORT_WIDTH * PORT_WRITE_OPS) throw new Error("Level 2 feature crossing drifted");
    this.#featureCrossingOps = ops;
    this.#featureCrossings = CHILD_COUNT * LEVEL2_PORT_WIDTH;
    this.#loaded = true;
  }

  step(): void {
    if (!this.#loaded || this.#aggregate) throw new Error("step requires one load and runs once");
    for (const child of this.#children) child.step();
    const views = this.#children.map((child) => child.commit());
    const recursive = this.#composite !== null && this.#action === "REUSE_AND_RECORD";
    let handles: [number, number, number, number] | null = null;
    if (recursive) {
      this.#composite!.chargeHandles(CHILD_COUNT);
      const read = this.#children.map((child) => child.handle());
      if (read.every((handle) => handle > 0)) {
        handles = [read[0]!, read[1]!, read[2]!, read[3]!];
        const found = this.#composite!.lookup(handles, views);
        if (found.kind === "hit") {
          this.#compositeHit = true;
          this.#aggregate = { ports: found.record.view.ports, edges: found.record.view.edges, outcome: found.record.view.outcome, ops: 0, aggregations: 0 };
          return;
        }
      }
    }
    for (const bond of INTER_CLUSTER_BONDS) {
      for (const direction of ["ab", "ba"] as const) {
        const dest = direction === "ab" ? bond.b : bond.a;
        this.#routeOps += deliverInterCluster(views, bond, direction, (edge, residue) => this.#children[dest]!.accept(edge, residue));
        this.#directedMessages += 1;
      }
    }
    const aggregate = aggregateCommitted({
      ports: views.map((view) => view.outcome),
      edgePairs: INTER_CLUSTER_BONDS.map((bond) => [views[bond.a]!.edges[bond.aEdge]!, views[bond.b]!.edges[bond.bEdge]!] as const),
    }, [], "aggregate");
    this.#aggregate = aggregate;
    this.#aggregationOps = aggregate.ops;
    this.#aggregations = aggregate.aggregations;
    if (recursive && handles) this.#composite!.write(handles, { ports: aggregate.ports, edges: aggregate.edges, outcome: aggregate.outcome });
  }

  /** Harness only. true when the Level 2 view came from a reused composite. */
  compositeHit(): boolean {
    return this.#compositeHit;
  }

  commit(): Level2ViewV10 {
    const aggregate = this.#aggregate;
    if (!aggregate) throw new Error("commit requires a step");
    if (!this.#committed) {
      const ledger = commitLedger(this.#options, [...aggregate.ports, ...aggregate.edges, aggregate.outcome]);
      this.#publishOps = ledger.publishOps;
      this.#publishCrossings = ledger.publishCrossings;
      this.#parentReadOps = ledger.parentReadOps;
      this.#parentReads = ledger.parentReads;
      this.#committed = true;
    }
    return { level: 2, ports: aggregate.ports, edges: aggregate.edges, outcome: aggregate.outcome };
  }

  accept(edge: number, residue: number): void {
    if (!this.#committed) throw new Error("a parent accept waits until the Level 2 unit has committed");
    if (!Number.isInteger(edge) || edge < 0 || edge >= 6) throw new Error("Level 2 accept edge is outside the six edges");
    if (!Number.isInteger(residue) || residue < 0 || residue >= MODULUS) throw new Error("Level 2 accept residue is outside 0..65535");
    this.#external.push(residue);
  }

  fold(): number {
    throw new Error("Level 3 is not built, so the Level 2 unit does not fold");
  }

  /** Level 2 own ledger only (children excluded). */
  ownAccounting(): UnitAccounting {
    return {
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
    };
  }

  accounting(): UnitAccounting {
    let total = this.ownAccounting();
    for (const child of this.#children) total = addAccounting(total, child.accounting());
    return total;
  }

  controlOps(): number {
    return this.#controlOps;
  }
}

export function createV10Children(
  cells: readonly Level0Cell[],
  options: UnitOptions,
  memories: readonly (PersistentSelfStore | null)[],
  defaultAction: Action = "COMPUTE_ONLY",
): readonly [Level1ClusterV10, Level1ClusterV10, Level1ClusterV10, Level1ClusterV10] {
  if (cells.length !== CELL_COUNT || memories.length !== CHILD_COUNT) throw new Error("a V0.9 supercluster has 16 cells and 4 child slots");
  const out: Level1ClusterV10[] = [];
  for (let child = 0; child < CHILD_COUNT; child += 1) {
    const base = child * CELLS_PER_CHILD;
    out.push(new Level1ClusterV10([cells[base]!, cells[base + 1]!, cells[base + 2]!, cells[base + 3]!], options, memories[child]!, defaultAction));
  }
  return [out[0]!, out[1]!, out[2]!, out[3]!];
}

export function assertV10SealRejectsPrivateRead(): { readonly attempts: number } {
  const cells = [new Level0Cell(), new Level0Cell(), new Level0Cell(), new Level0Cell()] as const;
  const sealed = sealV10Child(new Level1ClusterV10(cells, { commitInPlace: true }, null));
  let attempts = 0;
  for (const key of ["auditWitnesses", "cellAccounting", "path", "children", "witness", "executionTrace", "state", "faces"]) {
    attempts += 1;
    let threw = false;
    try {
      void (sealed as unknown as Record<string, unknown>)[key];
    } catch (error) {
      threw = error instanceof Error && error.message.startsWith("child internal state is not readable");
    }
    if (!threw) throw new Error(`sealed V0.9 child exposed ${key}`);
  }
  return { attempts };
}

