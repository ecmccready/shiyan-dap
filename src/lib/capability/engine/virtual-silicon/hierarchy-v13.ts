/**
 * Virtual Silicon V1.3 Level 2 unit. A copy of the V1.0 Level 2 parent (same four ports, six edges, inter-cluster
 * routing, aggregation, commit in place, recursive composite reuse keyed by the four child record handles) with one
 * declared cost reduction: direct port delivery (no Level 2 read-and-rewrite pass over the raw feature words).
 * Children are the frozen V1.0 Level 1 units, sealed with the frozen V1.0 seal, so the parent can call only
 * level, portCount, edgeCount, load, step, commit, accept, fold, accounting, configure, and handle. Any other read
 * throws. No new architectural level. This module does not modify V0 through V1.2.
 */
import { MODULUS } from "./cell";
import { addAccounting, aggregateCommitted, blankAccounting, type AggregateResult } from "./accounting-v08";
import { CHILD_COUNT, LEVEL2_PORT_WIDTH, childMessages } from "./cluster-v08";
import { INTER_CLUSTER_BONDS, deliverInterCluster } from "./routing-v08";
import { PORT_COUNT, type PortMessages, type UnitAccounting } from "./tetrahedral-unit-v07";
import { COMMIT_FLAG_OPS, CONTROL_OPS_PER_CHILD, type Action, type UnitOptions } from "./hierarchy-v09";
import { Level1ClusterV10, sealV10Child, type Level2ViewV10 } from "./hierarchy-v10";
import type { CompositeStore } from "./persistent-memory-v10";

/** The V1.0 commit-in-place ledger (one commit-flag write). V1.3 runs only the commit-in-place protocol. */
function commitLedger(options: UnitOptions, words: readonly number[]) {
  if (words.length !== 11) throw new Error("a committed view has 11 words");
  if (!options.commitInPlace) throw new Error("the V1.3 Level 2 unit runs only the commit-in-place protocol");
  return { publishOps: COMMIT_FLAG_OPS, publishCrossings: 1, parentReadOps: 0, parentReads: 0 };
}

export class Level2SuperclusterV13 {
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

  /**
   * V1.3 direct port delivery. Each 16-word Level 2 port slice is addressed to exactly one child, so the parent
   * hands the slice to that child's four ports unchanged instead of reading and rewriting every word first. The
   * child's own load reads and writes each of its 16 words (its feature crossing), so every input word still crosses
   * once into the unit that uses it. The parent's composite key is the four child record handles, so the parent never
   * needs the raw feature words. Feature crossing at Level 2: 0 operations.
   */
  load(messages: PortMessages): void {
    if (this.#loaded) throw new Error("a Level 2 unit loads once");
    if (messages.length !== PORT_COUNT) throw new Error("a Level 2 unit has four ports");
    for (let port = 0; port < PORT_COUNT; port += 1) {
      const message = messages[port]!;
      if (message.length !== LEVEL2_PORT_WIDTH) throw new Error("a Level 2 port carries 16 child feature words");
      if (this.#action !== null) {
        this.#children[port]!.configure(this.#action);
        this.#controlOps += CONTROL_OPS_PER_CHILD;
      }
      this.#children[port]!.load(childMessages(message));
    }
    this.#featureCrossingOps = 0;
    this.#featureCrossings = 0;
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

/** Check helper: the V1.3 parent cannot read any private child field (the frozen V1.0 seal throws). */
export function assertV13ParentSeesPortsOnly(children: readonly [Level1ClusterV10, Level1ClusterV10, Level1ClusterV10, Level1ClusterV10]): { readonly attempts: number; readonly refused: number } {
  const sealed = children.map((child) => sealV10Child(child));
  let attempts = 0;
  let refused = 0;
  for (const child of sealed) {
    for (const key of ["auditWitnesses", "cellAccounting", "path", "witness", "state", "faces", "views", "hit"]) {
      attempts += 1;
      try {
        void (child as unknown as Record<string, unknown>)[key];
      } catch (error) {
        if (error instanceof Error && error.message.startsWith("child internal state is not readable")) refused += 1;
      }
    }
  }
  return { attempts, refused };
}
