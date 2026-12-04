/**
 * Virtual Silicon V1.0 persistent, recursive `.self()` memory.
 * Level 1: one bounded record store per child slot. Level 2: one bounded composite store in the parent,
 * keyed by the four child record handles. Both stores serialize to a plain image between pre-declared runs
 * and reload from it. The image is untrusted: a loaded record is pending until it passes the full V0.9
 * witness chain on its first proposal. A record written from a fresh computation in this run, or one that
 * passed admission, is admitted, deep-frozen, and reused after exact identity, condition, generation, and
 * admission-tag gates. Software operation counts only. This module does not modify V0 through V0.9 and does not write Level 4.
 */
import { MODULUS, type VertexState } from "./cell";
import { aggregateCommitted } from "./accounting-v08";
import { INTER_CLUSTER_BONDS } from "./routing-v08";
import { CONDITION_KEY, IDENTITY_WIDTH, CONDITION_WIDTH, CELLS_PER_RECORD, WRITE_OPS as V09_WRITE_OPS, verifyEntry, type CellRecord, type L1ViewWords, type SelfEntry } from "./self-memory-v09";
import { SKIPPED_FACE_UPDATES } from "./skip-recovery";
import type { ResidueQuad } from "./tetrahedral-unit-v07";

export const GENERATION = 2;
export const STALE_GENERATION = 1;
export const L1_CAPACITY = 32;
export const L2_CAPACITY = 32;
export const VERSION_LIMIT = 2048;
/** Level 2 condition key. Word 0: 8 = the V0.8 Level 2 aggregation. Word 1: 1 = the V0.8 inter-cluster bond table. Word 2: 16 = modulo 65536. Word 3: 1 = add-and-mask aggregation. */
export const L2_CONDITION_KEY = [8, 1, 16, 1] as const;

// Level 1 ledger
export const L1_LOOKUP_OPS = IDENTITY_WIDTH + 1;
export const GATE_OPS = CONDITION_WIDTH + 1 + 1;
export const TOUCH_OPS = 1;
export const EVICT_OPS = 1;
export const FACE_DERIVE_OPS_PER_CELL = SKIPPED_FACE_UPDATES.length * 4 + 4;
export const L1_WRITE_OPS = V09_WRITE_OPS + CELLS_PER_RECORD * FACE_DERIVE_OPS_PER_CELL + 1 + 1;
/** Stored words per Level 1 record: identity 16, condition 4, generation 1, per cell (S 4, edges 6, local 1, folded 1, T 1, faces 4) = 17, view 11, slot version 1. */
export const L1_RECORD_WORDS = IDENTITY_WIDTH + CONDITION_WIDTH + 1 + CELLS_PER_RECORD * 17 + 11 + 1;
export const L1_BODY_WORDS = CELLS_PER_RECORD * 17 + 11;
export const L1_PERSIST_OPS = L1_RECORD_WORDS + 1;
export const TOMBSTONE_OPS = 1;
/** Load index per image record: read condition 4 + generation 1 + version 1, one gate compare. */
export const L1_LOAD_INDEX_OPS = CONDITION_WIDTH + 1 + 1 + 1;
export const L1_BODY_LOAD_OPS = L1_BODY_WORDS;
export const FACE_COMPARE_OPS = CELLS_PER_RECORD * 4;
export const L1_ADMISSION_OPS = 431 + FACE_COMPARE_OPS + 1;

// Level 2 ledger
export const HANDLE_OPS_PER_CHILD = 2;
export const L2_LOOKUP_OPS = 4 + 1;
export const L2_VIEW_WORDS = 11;
export const L2_WRITE_OPS = 4 + CONDITION_WIDTH + 1 + L2_VIEW_WORDS + 1 + 1;
export const L2_RECORD_WORDS = 4 + CONDITION_WIDTH + 1 + L2_VIEW_WORDS + 1;
export const L2_PERSIST_OPS = L2_RECORD_WORDS + 1;
export const L2_LOAD_INDEX_OPS = CONDITION_WIDTH + 1 + 4 + 1;
export const L2_BODY_LOAD_OPS = L2_VIEW_WORDS;
export const L2_ADMISSION_OPS = 63 + 11 + 1;

export const PERSISTENCE_RULE =
  `Persistence: each Level 1 child slot owns ${L1_CAPACITY} fixed record slots and the Level 2 parent owns ${L2_CAPACITY} composite slots. At the end of each run the store writes every record created in that run into its image slot (${L1_PERSIST_OPS} operations per Level 1 record, ${L2_PERSIST_OPS} per composite) and writes a tombstone (1 operation) into every image slot whose record was evicted or invalidated. Records already in the image and unchanged are not rewritten. At the start of the next run the store reads the index of every image record (${L1_LOAD_INDEX_OPS} operations per Level 1 record, ${L2_LOAD_INDEX_OPS} per composite). A record body is read only when the record is first proposed (${L1_BODY_LOAD_OPS} words for a Level 1 record, ${L2_BODY_LOAD_OPS} for a composite). Eviction is least recently used among live records, 1 operation.`;
export const GENERATION_RULE =
  `Generation and invalidation: every record carries the generation word. V1.0 writes generation ${GENERATION}. Generation ${STALE_GENERATION} is the V0.9 record format and is stale. Any other value is a wrong generation. At load, a record whose generation is not ${GENERATION}, or whose condition key differs from the current key, is invalidated: it is tombstoned (1 operation) and never enters the lookup table. A composite is also invalidated at load when any of its four child handles does not name a live Level 1 record in the same slot with the same version. A record that fails admission is invalidated in the same way and the task is computed fresh. Each image slot carries a version that increases by 1 on every write, so a handle names one record for the life of the image and is never reused (the version limit ${VERSION_LIMIT} is asserted).`;
export const CHEAP_CHECK_RULE =
  `Cheaper check (admission once): a record is admitted in exactly two ways. (1) Written from a fresh computation in this run: the stored words are copied from the registers that just computed them, faces are derived by the face-sum identity, and the record is deep-frozen. (2) Loaded from the image: it is pending until its first proposal, when it must pass the full V0.9 witness chain (431 operations) plus a comparison of its 16 stored face words with the faces the chain derives (16) and an admission-tag write (1). A composite loaded from the image must pass re-aggregation of its Level 2 view from the four admitted child views (63) and an 11-word compare, plus the tag (1). After admission, each reuse costs only the exact gates: 16-word identity compare plus index (${L1_LOOKUP_OPS}), condition 4 + generation 1 + admission tag 1 (${GATE_OPS}), and a recency touch (${TOUCH_OPS}). A Level 2 reuse costs 2 operations per child for its handle, a 4-word handle compare plus index (${L2_LOOKUP_OPS}), the same ${GATE_OPS}-operation gate, and a touch.`;
export const SOUNDNESS_RULE_V10 =
  "Why a passing cheap check implies the stored outputs equal a fresh computation. (D) Determinism: a Level 1 child's committed words (16 port words, 24 edge residues, 4 local and 4 folded outcomes, 4 face-sum totals, 16 faces, and the 11-word view) are a function F_c(x) of its 16 inbound feature words x under the condition key c alone: each task uses fresh cells, load reads only x, and step, commit, accept, fold, and aggregation read no other state. The Level 2 view is a function G of the four child views. (A) Admission: a record enters the admitted set only (1) by a write whose words are copied from the registers that computed F_c(x) for its own identity x in this run, with faces derived by the face-sum identity (proved for every legal feature), or (2) by passing the V0.9 witness chain, which recomputes every stored word from x by closed forms proved over the whole legal feature domain 1..250, and the face compare. So every admitted record holds exactly F_c(x) for its identity x. A composite is admitted only by a write from a fresh Level 2 aggregation of four admitted child views or by re-aggregation from them, so it holds exactly G of those views. (I) Immutability: admitted records are deep-frozen and the store exposes no mutating method; the image is a serialized copy, and loading never admits a record. A handle (slot, version) names one record for the life of the image because versions only increase. (G) Gates: reuse requires word-for-word identity equality (no hash), condition equality, generation equality, and the admission tag. Composite reuse requires the four handles of the child records that this task's children just reused, and that the composite is admitted. Therefore on a Level 1 reuse the returned words equal F_c(x) for this task's own inbound x, and on a Level 2 reuse the returned view equals G of this task's four child views, which is what a fresh computation would produce. Threat model, stated plainly: the image between runs is untrusted and is fully re-verified on first use; inside a run, an admitted record is trusted the way every arm, flat included, trusts its own registers. V0.9 re-ran the 431-operation chain on every reuse; V1.0 runs it once per loaded record per run and never on records it wrote itself.";

export type RecordV10 = SelfEntry & { readonly faces: readonly VertexState[] };

export type CompositeV10 = {
  readonly handles: readonly [number, number, number, number];
  readonly condition: readonly number[];
  readonly generation: number;
  readonly view: L1ViewWords;
};

export type L1ImageSlot = { readonly version: number; readonly record: RecordV10 | null };
export type L1Image = { readonly slots: readonly L1ImageSlot[] };
export type L2ImageSlot = { readonly version: number; readonly record: CompositeV10 | null };
export type L2Image = { readonly slots: readonly L2ImageSlot[] };

function mask(value: number): number {
  return value & (MODULUS - 1);
}

export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    for (const key of Object.keys(value as Record<string, unknown>)) deepFreeze((value as Record<string, unknown>)[key]);
    Object.freeze(value);
  }
  return value;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Faces by the face-sum identity from S and T. Same arithmetic as the V0.9 chain. */
export function facesFrom(state: ResidueQuad, total: number): VertexState {
  const derived = [0, 0, 0, 0];
  for (const row of SKIPPED_FACE_UPDATES) derived[row.face] = mask(mask(total - state[row.opposite]!) * 4);
  return [derived[0]!, derived[1]!, derived[2]!, derived[3]!];
}

export function recordFromEntry(entry: SelfEntry): RecordV10 {
  return { ...entry, generation: GENERATION, faces: entry.cells.map((cell: CellRecord) => facesFrom(cell.state, cell.total)) };
}

export type StoreMode = {
  /** true: admitted records are reused after the exact gates only. false: every reuse runs the full chain (V0.9 style). */
  readonly cheapVerify: boolean;
};

export type L1Counters = {
  lookups: number;
  verifiedHits: number;
  crossRunHits: number;
  misses: number;
  rejections: number;
  admissions: number;
  writes: number;
  evictions: number;
  invalidatedAtLoad: number;
  invalidatedAtAdmission: number;
  loadedRecords: number;
  persistedRecords: number;
  tombstones: number;
  lookupOps: number;
  gateOps: number;
  touchOps: number;
  writeOps: number;
  evictOps: number;
  bodyLoadOps: number;
  admissionOps: number;
  loadIndexOps: number;
  persistOps: number;
  tombstoneOps: number;
};

export function blankL1Counters(): L1Counters {
  return {
    lookups: 0, verifiedHits: 0, crossRunHits: 0, misses: 0, rejections: 0, admissions: 0, writes: 0, evictions: 0,
    invalidatedAtLoad: 0, invalidatedAtAdmission: 0, loadedRecords: 0, persistedRecords: 0, tombstones: 0,
    lookupOps: 0, gateOps: 0, touchOps: 0, writeOps: 0, evictOps: 0, bodyLoadOps: 0, admissionOps: 0, loadIndexOps: 0, persistOps: 0, tombstoneOps: 0,
  };
}

export const L1_OP_KEYS = ["lookupOps", "gateOps", "touchOps", "writeOps", "evictOps", "bodyLoadOps", "admissionOps", "loadIndexOps", "persistOps", "tombstoneOps"] as const;

export function l1MemoryOps(counters: L1Counters): number {
  return L1_OP_KEYS.reduce((sum, key) => sum + counters[key], 0);
}

type Status = "admitted" | "pending";
type LiveSlot = { version: number; record: RecordV10 | null; status: Status; fromImage: boolean; dirty: boolean; emptied: boolean; tombstoned: boolean };

export type L1Lookup =
  | { readonly kind: "hit"; readonly record: RecordV10; readonly handle: number }
  | { readonly kind: "miss" }
  | { readonly kind: "rejected"; readonly reasons: readonly string[] };

function keyOf(words: readonly number[]): string {
  return words.join(",");
}

function sameWords(left: readonly number[], right: readonly number[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

export class PersistentSelfStore {
  readonly #mode: StoreMode;
  readonly #slots: LiveSlot[];
  readonly #index = new Map<string, number>();
  #order: number[] = [];
  readonly counters: L1Counters = blankL1Counters();
  /** Reasons for every record invalidated at load, in image order. */
  readonly loadReasons: string[] = [];

  constructor(mode: StoreMode, image: L1Image | null = null) {
    this.#mode = mode;
    this.#slots = Array.from({ length: L1_CAPACITY }, () => ({ version: 0, record: null, status: "pending" as Status, fromImage: false, dirty: false, emptied: false, tombstoned: false }));
    if (image) this.#load(image);
  }

  #load(image: L1Image): void {
    if (image.slots.length !== L1_CAPACITY) throw new Error("image capacity drifted");
    image.slots.forEach((stored, index) => {
      const slot = this.#slots[index]!;
      slot.version = stored.version;
      if (!stored.record) return;
      this.counters.loadIndexOps += L1_LOAD_INDEX_OPS;
      const record = deepFreeze(clone(stored.record));
      const reason = record.generation === STALE_GENERATION ? "stale"
        : record.generation !== GENERATION ? "generation"
          : !sameWords(record.condition, CONDITION_KEY) ? "condition"
            : record.identity.length !== IDENTITY_WIDTH ? "identity" : null;
      if (reason) {
        this.loadReasons.push(reason);
        this.counters.invalidatedAtLoad += 1;
        this.counters.tombstones += 1;
        this.counters.tombstoneOps += TOMBSTONE_OPS;
        slot.emptied = true;
        slot.tombstoned = true;
        return;
      }
      slot.record = record;
      slot.status = "pending";
      slot.fromImage = true;
      this.counters.loadedRecords += 1;
      this.#index.set(keyOf(record.identity), index);
      this.#order.push(index);
    });
  }

  handleOf(index: number): number {
    return index * VERSION_LIMIT + this.#slots[index]!.version;
  }

  /** true when `handle` names a live record in this store (used by the composite load gate). */
  isLiveHandle(handle: number): boolean {
    const index = Math.floor(handle / VERSION_LIMIT);
    const slot = this.#slots[index];
    return slot !== undefined && slot.record !== null && this.handleOf(index) === handle;
  }

  lookup(inbound: readonly number[]): L1Lookup {
    if (inbound.length !== IDENTITY_WIDTH) throw new Error("a Level 1 child input has 16 words");
    this.counters.lookups += 1;
    this.counters.lookupOps += L1_LOOKUP_OPS;
    const index = this.#index.get(keyOf(inbound));
    if (index === undefined) {
      this.counters.misses += 1;
      return { kind: "miss" };
    }
    const slot = this.#slots[index]!;
    const record = slot.record!;
    this.counters.gateOps += GATE_OPS;
    const reasons: string[] = [];
    if (!sameWords(record.identity, inbound)) reasons.push("identity");
    if (!sameWords(record.condition, CONDITION_KEY)) reasons.push("condition");
    if (record.generation === STALE_GENERATION) reasons.push("stale");
    else if (record.generation !== GENERATION) reasons.push("generation");
    let admitted = slot.status === "admitted" && this.#mode.cheapVerify;
    if (reasons.length === 0 && !admitted) {
      if (slot.status === "pending") this.counters.bodyLoadOps += L1_BODY_LOAD_OPS;
      this.counters.admissionOps += L1_ADMISSION_OPS;
      const chain = verifyEntry(record, inbound);
      const faceOk = record.faces.length === CELLS_PER_RECORD && record.faces.every((face, cell) => sameWords(face, chain.faces[cell]!));
      if (!chain.identityOk) reasons.push("identity");
      if (!chain.conditionOk) reasons.push("condition");
      if (!chain.witnessOk) reasons.push("witness");
      if (!faceOk) reasons.push("faces");
      if (reasons.length === 0) {
        if (slot.status === "pending") this.counters.admissions += 1;
        slot.status = "admitted";
        admitted = true;
      }
    }
    if (!admitted || reasons.length > 0) {
      this.counters.rejections += 1;
      this.counters.invalidatedAtAdmission += 1;
      this.#drop(index);
      return { kind: "rejected", reasons: [...new Set(reasons)] };
    }
    this.counters.verifiedHits += 1;
    if (slot.fromImage) this.counters.crossRunHits += 1;
    this.counters.touchOps += TOUCH_OPS;
    this.#order = [...this.#order.filter((item) => item !== index), index];
    return { kind: "hit", record, handle: this.handleOf(index) };
  }

  #drop(index: number): void {
    const slot = this.#slots[index]!;
    if (slot.record) this.#index.delete(keyOf(slot.record.identity));
    slot.record = null;
    slot.dirty = false;
    slot.emptied = true;
    this.#order = this.#order.filter((item) => item !== index);
  }

  /** Write a record from a fresh computation. Returns its handle. */
  write(entry: SelfEntry): number {
    if (entry.identity.length !== IDENTITY_WIDTH || entry.cells.length !== CELLS_PER_RECORD) throw new Error("entry shape drifted");
    const record = deepFreeze(recordFromEntry(clone(entry)));
    const key = keyOf(record.identity);
    let index = this.#index.get(key);
    if (index === undefined) index = this.#slots.findIndex((slot) => slot.record === null);
    if (index === -1) {
      index = this.#order[0]!;
      this.#drop(index);
      this.counters.evictions += 1;
      this.counters.evictOps += EVICT_OPS;
    }
    const slot = this.#slots[index]!;
    if (slot.record) this.#index.delete(keyOf(slot.record.identity));
    slot.version += 1;
    if (slot.version >= VERSION_LIMIT) throw new Error("slot version limit reached");
    slot.record = record;
    slot.status = "admitted";
    slot.fromImage = false;
    slot.dirty = true;
    slot.emptied = false;
    this.#index.set(key, index);
    this.#order = [...this.#order.filter((item) => item !== index), index];
    this.counters.writes += 1;
    this.counters.writeOps += L1_WRITE_OPS;
    if (this.#index.size > L1_CAPACITY) throw new Error("memory exceeded its declared capacity");
    return this.handleOf(index);
  }

  /** End of run: write new records and tombstones into the image. Returns the next image. */
  persist(previous: L1Image | null): L1Image {
    const slots: L1ImageSlot[] = this.#slots.map((slot, index) => {
      const before = previous?.slots[index]?.record ?? null;
      if (slot.dirty && slot.record) {
        this.counters.persistedRecords += 1;
        this.counters.persistOps += L1_PERSIST_OPS;
        return { version: slot.version, record: clone(slot.record) };
      }
      if (slot.record) return { version: slot.version, record: before ? clone(before) : clone(slot.record) };
      if (before !== null && !slot.tombstoned) {
        this.counters.tombstones += 1;
        this.counters.tombstoneOps += TOMBSTONE_OPS;
      }
      return { version: slot.version, record: null };
    });
    return { slots };
  }

  liveRecords(): number {
    return this.#index.size;
  }

  newestRecord(): RecordV10 | null {
    const index = this.#order[this.#order.length - 1];
    return index === undefined ? null : this.#slots[index]!.record;
  }

  /** Harness only: records in recency order, oldest first. */
  recordsByRecency(): readonly RecordV10[] {
    return this.#order.map((index) => this.#slots[index]!.record!).filter((record) => record !== null);
  }
}

// ---------------------------------------------------------------------------
// Level 2 composite store

export type L2Counters = {
  lookups: number;
  verifiedHits: number;
  crossRunHits: number;
  misses: number;
  rejections: number;
  admissions: number;
  writes: number;
  evictions: number;
  invalidatedAtLoad: number;
  loadedRecords: number;
  persistedRecords: number;
  tombstones: number;
  handleOps: number;
  lookupOps: number;
  gateOps: number;
  touchOps: number;
  writeOps: number;
  evictOps: number;
  bodyLoadOps: number;
  admissionOps: number;
  loadIndexOps: number;
  persistOps: number;
  tombstoneOps: number;
};

export function blankL2Counters(): L2Counters {
  return {
    lookups: 0, verifiedHits: 0, crossRunHits: 0, misses: 0, rejections: 0, admissions: 0, writes: 0, evictions: 0, invalidatedAtLoad: 0,
    loadedRecords: 0, persistedRecords: 0, tombstones: 0,
    handleOps: 0, lookupOps: 0, gateOps: 0, touchOps: 0, writeOps: 0, evictOps: 0, bodyLoadOps: 0, admissionOps: 0, loadIndexOps: 0, persistOps: 0, tombstoneOps: 0,
  };
}

export const L2_OP_KEYS = ["handleOps", "lookupOps", "gateOps", "touchOps", "writeOps", "evictOps", "bodyLoadOps", "admissionOps", "loadIndexOps", "persistOps", "tombstoneOps"] as const;

export function l2MemoryOps(counters: L2Counters): number {
  return L2_OP_KEYS.reduce((sum, key) => sum + counters[key], 0);
}

type LiveComposite = { version: number; record: CompositeV10 | null; status: Status; fromImage: boolean; dirty: boolean; tombstoned: boolean };

export type L2Lookup =
  | { readonly kind: "hit"; readonly record: CompositeV10 }
  | { readonly kind: "miss" }
  | { readonly kind: "rejected"; readonly reasons: readonly string[] };

export class CompositeStore {
  readonly #mode: StoreMode;
  readonly #slots: LiveComposite[];
  readonly #index = new Map<string, number>();
  #order: number[] = [];
  readonly counters: L2Counters = blankL2Counters();
  readonly loadReasons: string[] = [];

  constructor(mode: StoreMode, image: L2Image | null = null, children: readonly PersistentSelfStore[] = []) {
    this.#mode = mode;
    this.#slots = Array.from({ length: L2_CAPACITY }, () => ({ version: 0, record: null, status: "pending" as Status, fromImage: false, dirty: false, tombstoned: false }));
    if (image) this.#load(image, children);
  }

  #load(image: L2Image, children: readonly PersistentSelfStore[]): void {
    if (image.slots.length !== L2_CAPACITY) throw new Error("composite image capacity drifted");
    image.slots.forEach((stored, index) => {
      const slot = this.#slots[index]!;
      slot.version = stored.version;
      if (!stored.record) return;
      this.counters.loadIndexOps += L2_LOAD_INDEX_OPS;
      const record = deepFreeze(clone(stored.record));
      const reason = record.generation === STALE_GENERATION ? "stale"
        : record.generation !== GENERATION ? "generation"
          : !sameWords(record.condition, L2_CONDITION_KEY) ? "condition"
            : !(record.handles.length === 4 && record.handles.every((handle, child) => children[child]?.isLiveHandle(handle) === true)) ? "handle" : null;
      if (reason) {
        this.loadReasons.push(reason);
        this.counters.invalidatedAtLoad += 1;
        this.counters.tombstones += 1;
        this.counters.tombstoneOps += TOMBSTONE_OPS;
        slot.tombstoned = true;
        return;
      }
      slot.record = record;
      slot.status = "pending";
      slot.fromImage = true;
      this.counters.loadedRecords += 1;
      this.#index.set(keyOf(record.handles), index);
      this.#order.push(index);
    });
  }

  chargeHandles(children: number): void {
    this.counters.handleOps += children * HANDLE_OPS_PER_CHILD;
  }

  /** Propose the composite for four reused child records. `childViews` are the admitted child views of this task. */
  lookup(handles: readonly number[], childViews: readonly L1ViewWords[]): L2Lookup {
    this.counters.lookups += 1;
    this.counters.lookupOps += L2_LOOKUP_OPS;
    const index = this.#index.get(keyOf(handles));
    if (index === undefined) {
      this.counters.misses += 1;
      return { kind: "miss" };
    }
    const slot = this.#slots[index]!;
    const record = slot.record!;
    this.counters.gateOps += GATE_OPS;
    const reasons: string[] = [];
    if (!sameWords(record.handles, handles)) reasons.push("identity");
    if (!sameWords(record.condition, L2_CONDITION_KEY)) reasons.push("condition");
    if (record.generation === STALE_GENERATION) reasons.push("stale");
    else if (record.generation !== GENERATION) reasons.push("generation");
    let admitted = slot.status === "admitted" && this.#mode.cheapVerify;
    if (reasons.length === 0 && !admitted) {
      if (slot.status === "pending") this.counters.bodyLoadOps += L2_BODY_LOAD_OPS;
      this.counters.admissionOps += L2_ADMISSION_OPS;
      const again = aggregateCommitted({
        ports: childViews.map((view) => view.outcome),
        edgePairs: INTER_CLUSTER_BONDS.map((bond) => [childViews[bond.a]!.edges[bond.aEdge]!, childViews[bond.b]!.edges[bond.bEdge]!] as const),
      }, [], "composite-admission");
      if (again.ops !== 63) throw new Error("composite admission aggregate drifted");
      const same = sameWords(again.ports, record.view.ports) && sameWords(again.edges, record.view.edges) && again.outcome === record.view.outcome;
      if (!same) reasons.push("witness");
      else {
        if (slot.status === "pending") this.counters.admissions += 1;
        slot.status = "admitted";
        admitted = true;
      }
    }
    if (!admitted || reasons.length > 0) {
      this.counters.rejections += 1;
      this.#index.delete(keyOf(record.handles));
      slot.record = null;
      slot.dirty = false;
      this.#order = this.#order.filter((item) => item !== index);
      return { kind: "rejected", reasons };
    }
    this.counters.verifiedHits += 1;
    if (slot.fromImage) this.counters.crossRunHits += 1;
    this.counters.touchOps += TOUCH_OPS;
    this.#order = [...this.#order.filter((item) => item !== index), index];
    return { kind: "hit", record };
  }

  write(handles: readonly [number, number, number, number], view: L1ViewWords): void {
    const record: CompositeV10 = deepFreeze({ handles: [...handles] as unknown as readonly [number, number, number, number], condition: [...L2_CONDITION_KEY], generation: GENERATION, view: clone(view) });
    const key = keyOf(handles);
    let index = this.#index.get(key);
    if (index === undefined) index = this.#slots.findIndex((slot) => slot.record === null);
    if (index === -1) {
      index = this.#order[0]!;
      const victim = this.#slots[index]!;
      if (victim.record) this.#index.delete(keyOf(victim.record.handles));
      this.#order = this.#order.slice(1);
      this.counters.evictions += 1;
      this.counters.evictOps += EVICT_OPS;
    }
    const slot = this.#slots[index]!;
    slot.version += 1;
    if (slot.version >= VERSION_LIMIT) throw new Error("composite version limit reached");
    slot.record = record;
    slot.status = "admitted";
    slot.fromImage = false;
    slot.dirty = true;
    this.#index.set(key, index);
    this.#order = [...this.#order.filter((item) => item !== index), index];
    this.counters.writes += 1;
    this.counters.writeOps += L2_WRITE_OPS;
  }

  persist(previous: L2Image | null): L2Image {
    const slots: L2ImageSlot[] = this.#slots.map((slot, index) => {
      const before = previous?.slots[index]?.record ?? null;
      if (slot.dirty && slot.record) {
        this.counters.persistedRecords += 1;
        this.counters.persistOps += L2_PERSIST_OPS;
        return { version: slot.version, record: clone(slot.record) };
      }
      if (slot.record) return { version: slot.version, record: clone(before ?? slot.record) };
      if (before !== null && !slot.tombstoned) {
        this.counters.tombstones += 1;
        this.counters.tombstoneOps += TOMBSTONE_OPS;
      }
      return { version: slot.version, record: null };
    });
    return { slots };
  }

  liveRecords(): number {
    return this.#index.size;
  }
}

export function assertPersistentLedger(): void {
  if (L1_LOOKUP_OPS !== 17 || GATE_OPS !== 6 || L1_WRITE_OPS !== 183 || L1_RECORD_WORDS !== 101 || L1_PERSIST_OPS !== 102
    || L1_LOAD_INDEX_OPS !== 7 || L1_BODY_LOAD_OPS !== 79 || L1_ADMISSION_OPS !== 448
    || L2_LOOKUP_OPS !== 5 || L2_WRITE_OPS !== 22 || L2_PERSIST_OPS !== 22 || L2_LOAD_INDEX_OPS !== 10 || L2_BODY_LOAD_OPS !== 11 || L2_ADMISSION_OPS !== 75) {
    throw new Error("persistent memory ledger drifted");
  }
}
