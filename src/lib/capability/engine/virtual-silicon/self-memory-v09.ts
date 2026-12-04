/**
 * Virtual Silicon V0.9 bounded `.self()` record for one Level 1 child slot.
 * A record is reused only when identity, execution conditions, generation, and an independent
 * witness chain recomputed from the incoming feature words all pass. The record never certifies itself.
 * Software operation counts only. This module does not modify V0 through V0.8 and does not write Level 4.
 */
import { EDGES, FACES, MODULUS, VERTEX_STEPS, type VertexState } from "./cell";
import { FOUR_CELL } from "./cluster-v04";
import { aggregateCommitted } from "./accounting-v08";
import {
  AGGREGATE_EDGE_OPS,
  AGGREGATE_OUTCOME_OPS,
  AGGREGATE_PORT_OPS,
  INTERFACE_COMPARE_OPS,
  type ResidueHex,
  type ResidueQuad,
} from "./tetrahedral-unit-v07";
import { FACE_SUM_HEADER, SKIPPED_FACE_UPDATES } from "./skip-recovery";

export const MEMORY_CAPACITY = 8;
export const IDENTITY_WIDTH = 16;
export const CONDITION_WIDTH = 4;
export const CELLS_PER_RECORD = 4;
export const CURRENT_GENERATION = 1;

/**
 * Execution-condition key. Word 0: cell rule (7 = the V0.7 Level 0 cell over the frozen V0 step).
 * Word 1: bond table (1 = the V0.4 four-cell bond table 0-1, 0-2, 0-3, 1-2, 1-3, 2-3).
 * Word 2: modulus exponent (16 = arithmetic modulo 65536). Word 3: fold rule (1 = received residues folded by add and mask).
 */
export const CONDITION_KEY = [7, 1, 16, 1] as const;

export const CAPACITY_RULE =
  "Each Level 1 child slot owns one bounded record store with capacity 8 entries. When a write would exceed 8 entries, the least recently used entry is evicted first. Use means a verified hit or a write. Eviction costs 1 counted operation (the index delete).";

export const ENTRY_RULE =
  "An entry holds the workload identity key (the 16 inbound feature words of the child, compared word for word, not a hash), the execution-condition key (4 words), the generation word, the committed outputs (for each of the 4 cells: the 4 committed port words S, the 6 committed edge residues, the local outcome, and the folded outcome; then the 11-word Level 1 committed view), and the verification witness (for each cell the face-sum residue T = S0 + S1 + S2 + S3 mod 65536). A write first derives T for each cell (3 adds and 1 mask, 16 operations for 4 cells), then costs 1 operation per stored word plus 1 index insert: 16 + 16 + 4 + 1 + 4 x 13 + 11 + 1 = 101.";

export const REUSE_RULE =
  "Reuse is allowed only when all of these pass on the same lookup: (1) identity: the 16 stored identity words equal the 16 inbound words; (2) conditions: the 4 stored condition words equal the current condition key; (3) generation: the stored generation equals the current generation, otherwise the entry is stale; (4) correctness: an independent witness chain recomputed from the inbound feature words and the stored port words matches every stored committed word. The chain has no early exit, so its cost is the same on every verified lookup. A failed lookup falls back to full computation through the cells, and the fresh commit overwrites the rejected entry.";

export const SOUNDNESS_RULE =
  "Why the witness chain is sound. (a) Vertex binding: the V0 vertex update starts at f and applies VERTEX_STEPS = 8 rounds of x -> c*x + f + k modulo 65536 with c = v + 3. Every round is affine in f over the ring of integers modulo 65536, so S_v = (A_v * f_v + K_v) mod 65536 for constants A_v and K_v computed from the frozen recurrence. The check script proves the identity for every legal feature 1..250 on all four vertices. A stored port word that does not belong to the inbound features fails this check, even when every other stored word was forged to agree with it. (b) Edge residues: each committed edge must equal (S_u + S_v) mod 65536 on its declared edge, which is the V0 edge payload. (c) Face sum: the V0 face loop adds S_i + S_j + S_k four times, so each face equals 4 * (T - S_opposite) mod 65536 with T = S0 + S1 + S2 + S3. That is the frozen V0.2 face-sum identity used by the 4D-SCP STUB recovery rule; this chain recomputes it in software and does not call the stub. (d) Local outcome: the sum of the four faces and six edges modulo 65536, as in the V0 step. (e) Fold: each cell's folded outcome is its local outcome plus the residues its bonded neighbours send on the V0.4 bonds, taken from the neighbours' already checked edges. (f) The Level 1 view is re-aggregated from the checked cell words with the V0.8 aggregation and compared word for word. Together (a) through (f) recompute every stored committed word from the inbound features, so a stored word that differs from what the V0 cell would compute is rejected. The chain is cheaper than recomputation because (a) and (c) are closed forms of the V0 loops. Those closed forms could also shorten fresh computation in every arm, flat included; V0.9 does not use them for fresh computation, so every computed task runs the frozen V0 step.";

export const LOOKUP_OPS = IDENTITY_WIDTH + 1;
/** Face-sum residue T for each stored cell: three adds and one mask. */
export const WITNESS_DERIVE_OPS_PER_CELL = 4;
export const WRITE_OPS = CELLS_PER_RECORD * WITNESS_DERIVE_OPS_PER_CELL + IDENTITY_WIDTH + CONDITION_WIDTH + 1 + CELLS_PER_RECORD * 13 + 11 + 1;
export const EVICT_OPS = 1;
export const LRU_TOUCH_OPS = 1;
export const VERTEX_BIND_OPS_PER_CELL = 4 * 4;
export const EDGE_WITNESS_OPS_PER_CELL = EDGES.length * 3;
export const FACE_SUM_OPS_PER_CELL = 4 + 1 + FACES.length * 4;
export const LOCAL_OUTCOME_OPS_PER_CELL = 1 + FACES.length * 2 + EDGES.length * 2 + 1;
export const FOLD_OPS_PER_CELL = 3 * 2 + 1;
export const CELL_WITNESS_OPS =
  VERTEX_BIND_OPS_PER_CELL + EDGE_WITNESS_OPS_PER_CELL + FACE_SUM_OPS_PER_CELL + LOCAL_OUTCOME_OPS_PER_CELL + FOLD_OPS_PER_CELL;
export const VIEW_WITNESS_OPS = 4 * AGGREGATE_PORT_OPS + 6 * AGGREGATE_EDGE_OPS + AGGREGATE_OUTCOME_OPS + INTERFACE_COMPARE_OPS;
export const VERIFY_OPS = IDENTITY_WIDTH + CONDITION_WIDTH + 1 + CELLS_PER_RECORD * CELL_WITNESS_OPS + VIEW_WITNESS_OPS;

export type CellRecord = {
  readonly state: ResidueQuad;
  readonly edges: ResidueHex;
  readonly localOutcome: number;
  readonly foldedOutcome: number;
  readonly total: number;
};

export type L1ViewWords = {
  readonly ports: ResidueQuad;
  readonly edges: ResidueHex;
  readonly outcome: number;
};

export type SelfEntry = {
  readonly identity: readonly number[];
  readonly condition: readonly number[];
  readonly generation: number;
  readonly cells: readonly CellRecord[];
  readonly view: L1ViewWords;
};

export type VerifyResult = {
  readonly accepted: boolean;
  readonly identityOk: boolean;
  readonly conditionOk: boolean;
  readonly generationOk: boolean;
  readonly witnessOk: boolean;
  readonly ops: number;
  readonly faces: readonly VertexState[];
};

function mask(value: number): number {
  return value & (MODULUS - 1);
}

function iterateVertex(feature: number, vertex: number): number {
  const coefficient = vertex + 3;
  let local = feature;
  for (let index = 0; index < VERTEX_STEPS; index += 1) local = mask(Math.imul(local, coefficient) + feature + index);
  return local;
}

/** Closed-form constants of the V0 vertex recurrence. S_v = (A_v * f + K_v) mod 65536. */
export const VERTEX_AFFINE: readonly { readonly a: number; readonly k: number }[] = [0, 1, 2, 3].map((vertex) => {
  const k = iterateVertex(0, vertex);
  const a = mask(iterateVertex(1, vertex) - k);
  return { a, k };
});

/** Static proof over the whole legal feature domain. Not part of any arm's ledger. */
export function assertVertexClosedForm(): { readonly cases: number } {
  let cases = 0;
  for (let vertex = 0; vertex < 4; vertex += 1) {
    const affine = VERTEX_AFFINE[vertex]!;
    for (let feature = 1; feature <= 250; feature += 1) {
      const closed = mask(Math.imul(affine.a, feature) + affine.k);
      if (closed !== iterateVertex(feature, vertex)) throw new Error(`vertex closed form failed at vertex ${vertex} feature ${feature}`);
      cases += 1;
    }
  }
  if (FACE_SUM_HEADER !== 1 || SKIPPED_FACE_UPDATES.length !== 4) throw new Error("face-sum identity table drifted");
  return { cases };
}

/** Received residues for cell `index` in V0.7 route order: bond list order, a-to-b then b-to-a. */
export function receivedFor(index: number, edgesOf: (cell: number) => readonly number[]): number[] {
  const received: number[] = [];
  for (const bond of FOUR_CELL.bonds) {
    if (bond.b === index) received.push(edgesOf(bond.a)[bond.aEdge]!);
    if (bond.a === index) received.push(edgesOf(bond.b)[bond.bEdge]!);
  }
  return received;
}

/**
 * Independent witness chain. Recomputes every stored committed word from the inbound features
 * and the stored port words. No early exit: every step runs and is counted.
 */
export function verifyEntry(entry: SelfEntry, inbound: readonly number[]): VerifyResult {
  if (inbound.length !== IDENTITY_WIDTH) throw new Error("a Level 1 child input has 16 words");
  let ops = 0;
  let identityOk = entry.identity.length === IDENTITY_WIDTH;
  for (let index = 0; index < IDENTITY_WIDTH; index += 1) {
    ops += 1;
    if (entry.identity[index] !== inbound[index]) identityOk = false;
  }
  let conditionOk = entry.condition.length === CONDITION_WIDTH;
  for (let index = 0; index < CONDITION_WIDTH; index += 1) {
    ops += 1;
    if (entry.condition[index] !== CONDITION_KEY[index]) conditionOk = false;
  }
  ops += 1;
  const generationOk = entry.generation === CURRENT_GENERATION;
  let witnessOk = entry.cells.length === CELLS_PER_RECORD;
  const faces: VertexState[] = [];
  for (let cell = 0; cell < CELLS_PER_RECORD; cell += 1) {
    const record = entry.cells[cell]!;
    const S = record.state;
    for (let vertex = 0; vertex < 4; vertex += 1) {
      const feature = inbound[cell * 4 + vertex]!;
      const affine = VERTEX_AFFINE[vertex]!;
      const product = Math.imul(affine.a, feature);
      ops += 1;
      const sum = product + affine.k;
      ops += 1;
      const expected = mask(sum);
      ops += 1;
      ops += 1;
      if (expected !== S[vertex]) witnessOk = false;
    }
    EDGES.forEach(([left, right], edge) => {
      const sum = S[left]! + S[right]!;
      ops += 1;
      const residue = mask(sum);
      ops += 1;
      ops += 1;
      if (residue !== record.edges[edge]) witnessOk = false;
    });
    const pairA = S[0]! + S[1]!;
    ops += 1;
    const pairB = S[2]! + S[3]!;
    ops += 1;
    const pairs = pairA + pairB;
    ops += 1;
    const total = mask(pairs);
    ops += 1;
    ops += 1;
    if (total !== record.total) witnessOk = false;
    const derived = [0, 0, 0, 0];
    for (const row of SKIPPED_FACE_UPDATES) {
      const diff = total - S[row.opposite]!;
      ops += 1;
      const masked = mask(diff);
      ops += 1;
      const times = masked * 4;
      ops += 1;
      derived[row.face] = mask(times);
      ops += 1;
    }
    faces.push([derived[0]!, derived[1]!, derived[2]!, derived[3]!]);
    let outcome = 0;
    ops += 1;
    for (const face of derived) {
      outcome = mask(outcome + face);
      ops += 2;
    }
    for (const edge of record.edges) {
      outcome = mask(outcome + edge);
      ops += 2;
    }
    ops += 1;
    if (outcome !== record.localOutcome) witnessOk = false;
  }
  for (let cell = 0; cell < CELLS_PER_RECORD; cell += 1) {
    const received = receivedFor(cell, (other) => entry.cells[other]!.edges);
    if (received.length !== 3) throw new Error("a four-cell cluster cell has three bonds");
    let folded = entry.cells[cell]!.localOutcome;
    for (const residue of received) {
      folded = mask(folded + residue);
      ops += 2;
    }
    ops += 1;
    if (folded !== entry.cells[cell]!.foldedOutcome) witnessOk = false;
  }
  const trace: string[] = [];
  const aggregate = aggregateCommitted({
    ports: entry.cells.map((cell) => cell.foldedOutcome),
    edgePairs: FOUR_CELL.bonds.map((bond) => [entry.cells[bond.a]!.edges[bond.aEdge]!, entry.cells[bond.b]!.edges[bond.bEdge]!] as const),
  }, trace, "witness");
  ops += aggregate.ops;
  for (let index = 0; index < 4; index += 1) {
    ops += 1;
    if (aggregate.ports[index] !== entry.view.ports[index]) witnessOk = false;
  }
  for (let index = 0; index < 6; index += 1) {
    ops += 1;
    if (aggregate.edges[index] !== entry.view.edges[index]) witnessOk = false;
  }
  ops += 1;
  if (aggregate.outcome !== entry.view.outcome) witnessOk = false;
  if (ops !== VERIFY_OPS) throw new Error(`witness chain counted ${ops}, declared ${VERIFY_OPS}`);
  return {
    accepted: identityOk && conditionOk && generationOk && witnessOk,
    identityOk,
    conditionOk,
    generationOk,
    witnessOk,
    ops,
    faces,
  };
}

export type MemoryCounters = {
  lookups: number;
  candidates: number;
  verifiedHits: number;
  misses: number;
  rejections: number;
  rejectedIdentity: number;
  rejectedCondition: number;
  rejectedStale: number;
  rejectedWitness: number;
  writes: number;
  evictions: number;
  lookupOps: number;
  verifyOps: number;
  writeOps: number;
  evictOps: number;
  touchOps: number;
};

export function blankCounters(): MemoryCounters {
  return {
    lookups: 0,
    candidates: 0,
    verifiedHits: 0,
    misses: 0,
    rejections: 0,
    rejectedIdentity: 0,
    rejectedCondition: 0,
    rejectedStale: 0,
    rejectedWitness: 0,
    writes: 0,
    evictions: 0,
    lookupOps: 0,
    verifyOps: 0,
    writeOps: 0,
    evictOps: 0,
    touchOps: 0,
  };
}

export function memoryOpsOf(counters: MemoryCounters): number {
  return counters.lookupOps + counters.verifyOps + counters.writeOps + counters.evictOps + counters.touchOps;
}

export type LookupOutcome =
  | { readonly kind: "hit"; readonly entry: SelfEntry; readonly faces: readonly VertexState[] }
  | { readonly kind: "miss" }
  | { readonly kind: "rejected"; readonly reasons: readonly string[] };

function keyOf(words: readonly number[]): string {
  return words.join(",");
}

/** Bounded LRU store owned by one Level 1 child slot. */
export class SelfMemory {
  readonly #entries = new Map<string, SelfEntry>();
  #order: string[] = [];
  readonly counters: MemoryCounters = blankCounters();

  get size(): number {
    return this.#entries.size;
  }

  /** Read-only snapshot for the probe harness. */
  newestEntry(): SelfEntry | null {
    const key = this.#order[this.#order.length - 1];
    return key === undefined ? null : this.#entries.get(key) ?? null;
  }

  lookup(inbound: readonly number[]): LookupOutcome {
    if (inbound.length !== IDENTITY_WIDTH) throw new Error("a Level 1 child input has 16 words");
    this.counters.lookups += 1;
    this.counters.lookupOps += LOOKUP_OPS;
    const key = keyOf(inbound);
    const entry = this.#entries.get(key);
    if (!entry) {
      this.counters.misses += 1;
      return { kind: "miss" };
    }
    this.counters.candidates += 1;
    const verified = verifyEntry(entry, inbound);
    this.counters.verifyOps += verified.ops;
    if (!verified.accepted) {
      this.counters.rejections += 1;
      const reasons: string[] = [];
      if (!verified.identityOk) {
        this.counters.rejectedIdentity += 1;
        reasons.push("identity");
      }
      if (!verified.conditionOk) {
        this.counters.rejectedCondition += 1;
        reasons.push("condition");
      }
      if (!verified.generationOk) {
        this.counters.rejectedStale += 1;
        reasons.push("stale");
      }
      if (!verified.witnessOk) {
        this.counters.rejectedWitness += 1;
        reasons.push("witness");
      }
      return { kind: "rejected", reasons };
    }
    this.counters.verifiedHits += 1;
    this.counters.touchOps += LRU_TOUCH_OPS;
    this.#order = [...this.#order.filter((item) => item !== key), key];
    return { kind: "hit", entry, faces: verified.faces };
  }

  write(entry: SelfEntry): void {
    if (entry.identity.length !== IDENTITY_WIDTH || entry.cells.length !== CELLS_PER_RECORD) throw new Error("entry shape drifted");
    const key = keyOf(entry.identity);
    if (!this.#entries.has(key) && this.#entries.size >= MEMORY_CAPACITY) {
      const victim = this.#order[0]!;
      this.#order = this.#order.slice(1);
      this.#entries.delete(victim);
      this.counters.evictions += 1;
      this.counters.evictOps += EVICT_OPS;
    }
    this.#entries.set(key, entry);
    this.#order = [...this.#order.filter((item) => item !== key), key];
    this.counters.writes += 1;
    this.counters.writeOps += WRITE_OPS;
    if (this.#entries.size > MEMORY_CAPACITY) throw new Error("memory exceeded its declared capacity");
  }

  /** Probe harness only: plant an entry under a chosen key so the gate can be tested. Not used by any arm's task path. */
  plantForProbe(key: readonly number[], entry: SelfEntry): void {
    this.#entries.set(keyOf(key), entry);
    this.#order = [...this.#order.filter((item) => item !== keyOf(key)), keyOf(key)];
  }

  removeForProbe(key: readonly number[]): void {
    this.#entries.delete(keyOf(key));
    this.#order = this.#order.filter((item) => item !== keyOf(key));
  }
}

/** Derive a fully self-consistent entry from chosen port words. Used to build a consistent forgery probe. */
export function deriveEntry(identity: readonly number[], states: readonly ResidueQuad[], condition: readonly number[] = CONDITION_KEY, generation = CURRENT_GENERATION): SelfEntry {
  const cells = states.map((S) => {
    const edges = EDGES.map(([left, right]) => mask(S[left]! + S[right]!));
    const total = mask(S[0]! + S[1]! + S[2]! + S[3]!);
    const faces = SKIPPED_FACE_UPDATES.map((row) => mask(mask(total - S[row.opposite]!) * 4));
    let outcome = 0;
    for (const face of faces) outcome = mask(outcome + face);
    for (const edge of edges) outcome = mask(outcome + edge);
    return { state: S, edges: edges as unknown as ResidueHex, localOutcome: outcome, total };
  });
  const withFold: CellRecord[] = cells.map((cell, index) => {
    const received = receivedFor(index, (other) => cells[other]!.edges);
    let folded = cell.localOutcome;
    for (const residue of received) folded = mask(folded + residue);
    return { ...cell, foldedOutcome: folded };
  });
  const view = aggregateCommitted({
    ports: withFold.map((cell) => cell.foldedOutcome),
    edgePairs: FOUR_CELL.bonds.map((bond) => [withFold[bond.a]!.edges[bond.aEdge]!, withFold[bond.b]!.edges[bond.bEdge]!] as const),
  }, [], "derive");
  return {
    identity: [...identity],
    condition: [...condition],
    generation,
    cells: withFold,
    view: { ports: view.ports, edges: view.edges, outcome: view.outcome },
  };
}

export function assertMemoryLedger(): void {
  if (LOOKUP_OPS !== 17 || WRITE_OPS !== 101 || CELL_WITNESS_OPS !== 84 || VIEW_WITNESS_OPS !== 74 || VERIFY_OPS !== 431) {
    throw new Error("memory ledger drifted");
  }
}
