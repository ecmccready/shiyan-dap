/**
 * Virtual Silicon V1.4 expected-cost estimator: a symbolic mirror of the frozen V1.0 memory stores (one Level 1 store
 * per cluster position, one Level 2 composite store: same slots, LRU order, versions, handles, dirty bits, persistence
 * images, load-time handle gates) and of the frozen V0.9 controller, replayed over a family's declared symbolic plan.
 * It counts events, never touches features or seeds, and prices each event with
 *   (i) per-task path costs measured on the calibration instances (verification-gated), and
 *  (ii) the frozen engine ledger constants (asserted by assertPersistentLedger) for record-proportional memory work.
 * Every price is checked to reproduce the calibration buckets exactly before an action is admitted.
 * Software operation counts only. No new level. Does not write Level 4.
 */
import {
  EVICT_OPS,
  GATE_OPS,
  L1_CAPACITY,
  L1_LOAD_INDEX_OPS,
  L1_PERSIST_OPS,
  L2_ADMISSION_OPS,
  L2_BODY_LOAD_OPS,
  L2_CAPACITY,
  L2_LOAD_INDEX_OPS,
  L2_LOOKUP_OPS,
  L2_PERSIST_OPS,
  L2_WRITE_OPS,
  TOMBSTONE_OPS,
  TOUCH_OPS,
  HANDLE_OPS_PER_CHILD,
  VERSION_LIMIT,
  assertPersistentLedger,
} from "./persistent-memory-v10";
import { AutonomyController, DECISION_OPS, EVIDENCE_READ_OPS } from "./autonomy-v09";
import { CHILD_COUNT } from "./cluster-v08";

/** A memory operation is charged once in total ops and once more, at weight 2, in the memory term. */
const MEM = 3;

export type Shape = { readonly runs: number; readonly epochsPerRun: number; readonly tasksPerEpoch: number };

type Slot = { version: number; key: string | null; pending: boolean; dirty: boolean; tombstoned: boolean };
type Image = { version: number; key: string | null }[];

class SymStore {
  readonly slots: Slot[];
  index = new Map<string, number>();
  order: number[] = [];
  ops = 0;
  constructor(capacity: number) {
    this.slots = Array.from({ length: capacity }, () => ({ version: 0, key: null, pending: false, dirty: false, tombstoned: false }));
  }
  handle(index: number): number {
    return index * VERSION_LIMIT + this.slots[index]!.version;
  }
  isLive(handle: number): boolean {
    const index = Math.floor(handle / VERSION_LIMIT);
    const slot = this.slots[index];
    return slot !== undefined && slot.key !== null && this.handle(index) === handle;
  }
  /** Returns "miss", "within" (admitted record), or "cross" (record loaded from the image, first use: body load + admission). */
  lookup(key: string): { outcome: "miss" | "within" | "cross"; handle: number } {
    this.ops += 1;
    const index = this.index.get(key);
    if (index === undefined) return { outcome: "miss", handle: 0 };
    const slot = this.slots[index]!;
    const outcome = slot.pending ? "cross" : "within";
    slot.pending = false;
    this.order = [...this.order.filter((item) => item !== index), index];
    return { outcome, handle: this.handle(index) };
  }
  write(key: string): { handle: number; evicted: boolean } {
    this.ops += 1;
    let index = this.index.get(key);
    if (index === undefined) index = this.slots.findIndex((slot) => slot.key === null);
    let evicted = false;
    if (index === -1) {
      index = this.order[0]!;
      const victim = this.slots[index]!;
      if (victim.key !== null) this.index.delete(victim.key);
      victim.key = null;
      this.order = this.order.slice(1);
      evicted = true;
    }
    const slot = this.slots[index]!;
    slot.version += 1;
    slot.key = key;
    slot.pending = false;
    slot.dirty = true;
    this.index.set(key, index);
    this.order = [...this.order.filter((item) => item !== index), index];
    return { handle: this.handle(index), evicted };
  }
  /** Persist: dirty live records are written (persist cost), emptied image slots get a tombstone, the image is the live set. */
  persist(previous: Image | null): { image: Image; persisted: number; tombstones: number } {
    let persisted = 0;
    let tombstones = 0;
    const image = this.slots.map((slot, index) => {
      this.ops += 1;
      const before = previous?.[index]?.key ?? null;
      if (slot.dirty && slot.key !== null) persisted += 1;
      else if (slot.key === null && before !== null && !slot.tombstoned) tombstones += 1;
      return { version: slot.version, key: slot.key };
    });
    return { image, persisted, tombstones };
  }
  /** Load: every image record pays its index cost; `valid` decides whether it is restored (pending) or tombstoned. */
  load(image: Image, valid: (key: string) => boolean): { loaded: number; tombstones: number } {
    let loaded = 0;
    let tombstones = 0;
    image.forEach((stored, index) => {
      this.ops += 1;
      const slot = this.slots[index]!;
      slot.version = stored.version;
      if (stored.key === null) return;
      loaded += 1;
      if (!valid(stored.key)) {
        tombstones += 1;
        slot.tombstoned = true;
        return;
      }
      slot.key = stored.key;
      slot.pending = true;
      this.index.set(stored.key, index);
      this.order.push(index);
    });
    return { loaded, tombstones };
  }
}

export type EventCounts = {
  tasks: number; computeOnlyTasks: number; reuseTasks: number;
  childMiss: number; childWithin: number; childCross: number; childEvict: number;
  compMiss: number; compWithin: number; compCross: number; compEvict: number;
  decisions: number; l1Persist: number; l1Load: number; l1Tomb: number; l2Persist: number; l2Load: number; l2Tomb: number;
  probeHarness: number; planningOps: number;
};

/**
 * Replays the declared symbolic plan (per task, the four cluster-position keys) through the store and controller
 * mirror. `recursion` adds the composite store (Level 2 reuse). Persistence is on, as in both memory arms.
 */
export function simulate(plan: readonly (readonly string[])[], shape: Shape, recursion: boolean): EventCounts {
  const perRun = shape.epochsPerRun * shape.tasksPerEpoch;
  if (plan.length !== shape.runs * perRun) throw new Error("plan length does not match the shape");
  const c: EventCounts = { tasks: plan.length, computeOnlyTasks: 0, reuseTasks: 0, childMiss: 0, childWithin: 0, childCross: 0, childEvict: 0, compMiss: 0, compWithin: 0, compCross: 0, compEvict: 0, decisions: 0, l1Persist: 0, l1Load: 0, l1Tomb: 0, l2Persist: 0, l2Load: 0, l2Tomb: 0, probeHarness: 0, planningOps: 0 };
  let l1Images: (Image | null)[] = [null, null, null, null];
  let l2Image: Image | null = null;
  let stores: SymStore[] = [];
  let composite: SymStore | null = null;
  let controller = new AutonomyController();
  let epochLookups = 0;
  let epochHits = 0;
  const allStores: SymStore[] = [];
  plan.forEach((keys, g) => {
    const run = Math.floor(g / perRun);
    const inRun = g % perRun;
    const epoch = Math.floor(inRun / shape.tasksPerEpoch);
    const slot = inRun % shape.tasksPerEpoch;
    if (inRun === 0) {
      stores = Array.from({ length: CHILD_COUNT }, () => new SymStore(L1_CAPACITY));
      allStores.push(...stores);
      stores.forEach((store, index) => {
        const image = l1Images[index];
        if (image) c.l1Load += store.load(image, () => true).loaded;
      });
      composite = recursion ? new SymStore(L2_CAPACITY) : null;
      if (composite) allStores.push(composite);
      if (composite && l2Image) {
        const loaded = composite.load(l2Image, (key) => key.split("/").every((handle, child) => stores[child]!.isLive(Number(handle))));
        c.l2Load += loaded.loaded;
        c.l2Tomb += loaded.tombstones;
      }
      controller = new AutonomyController();
      epochLookups = 0;
      epochHits = 0;
    }
    const action = controller.action();
    if (action === "COMPUTE_ONLY") c.computeOnlyTasks += 1;
    else {
      c.reuseTasks += 1;
      const handles = keys.map((key, child) => {
        const store = stores[child]!;
        const found = store.lookup(key);
        epochLookups += 1;
        if (found.outcome === "miss") {
          c.childMiss += 1;
          const written = store.write(key);
          if (written.evicted) c.childEvict += 1;
          return written.handle;
        }
        epochHits += 1;
        if (found.outcome === "cross") c.childCross += 1;
        else c.childWithin += 1;
        return found.handle;
      });
      if (composite) {
        const key = handles.join("/");
        const found = (composite as SymStore).lookup(key);
        if (found.outcome === "miss") {
          c.compMiss += 1;
          if ((composite as SymStore).write(key).evicted) c.compEvict += 1;
        } else if (found.outcome === "cross") c.compCross += 1;
        else c.compWithin += 1;
      }
    }
    const endOfEpoch = slot === shape.tasksPerEpoch - 1;
    if (endOfEpoch && epoch === 1 && run === 0) c.probeHarness += 1;
    if (endOfEpoch && epoch < shape.epochsPerRun - 1) {
      controller.decide(epoch, { lookups: epochLookups, verifiedHits: epochHits, rejections: 0 });
      c.decisions += 1;
    }
    if (endOfEpoch) {
      epochLookups = 0;
      epochHits = 0;
    }
    if (inRun === perRun - 1) {
      l1Images = stores.map((store, index) => {
        const out = store.persist(l1Images[index] ?? null);
        c.l1Persist += out.persisted;
        c.l1Tomb += out.tombstones;
        return out.image;
      });
      if (composite) {
        const out = (composite as SymStore).persist(l2Image);
        c.l2Persist += out.persisted;
        c.l2Tomb += out.tombstones;
        l2Image = out.image;
      }
    }
  });
  c.planningOps = allStores.reduce((sum, store) => sum + store.ops, 0) + c.decisions * (EVIDENCE_READ_OPS + DECISION_OPS);
  return c;
}

// ---------------------------------------------------------------------------
// Prices

/** Engine ledger constants used as prices (proxy units). Asserted against the frozen ledger. */
export function enginePrices() {
  assertPersistentLedger();
  return {
    decision: EVIDENCE_READ_OPS + DECISION_OPS,
    l1Evict: EVICT_OPS * MEM,
    l1Persist: L1_PERSIST_OPS * MEM,
    l1Load: L1_LOAD_INDEX_OPS * MEM,
    tombstone: TOMBSTONE_OPS * MEM,
    compositeMissMemory: (CHILD_COUNT * HANDLE_OPS_PER_CHILD + L2_LOOKUP_OPS + L2_WRITE_OPS) * MEM,
    compositeHitMemory: (CHILD_COUNT * HANDLE_OPS_PER_CHILD + L2_LOOKUP_OPS + GATE_OPS + TOUCH_OPS) * MEM,
    compositeCrossMemory: (CHILD_COUNT * HANDLE_OPS_PER_CHILD + L2_LOOKUP_OPS + GATE_OPS + L2_BODY_LOAD_OPS + L2_ADMISSION_OPS + TOUCH_OPS) * MEM,
    compositeEvict: EVICT_OPS * MEM,
    l2Persist: L2_PERSIST_OPS * MEM,
    l2Load: L2_LOAD_INDEX_OPS * MEM,
  };
}

export type Buckets = readonly [number, number, number, number];

/**
 * Calibration prices from the V1.3 calibration shape (4 distinct whole tasks, 2 runs x 2 epochs; buckets B00 first
 * sight, B01 within-run repeat + probe harness + run-0 persistence, B10 cross-run admission + load, B11 within-run repeat).
 * Returns per-task path costs and the L2 skip value, and asserts that they reproduce all eight buckets exactly.
 */
export function calibratedPrices(b: { memoryless: Record<"L0-recompute" | "L0-recompute-loops" | "L2-delegate-recompute", Buckets>; l1: Buckets; l2: Buckets }) {
  const e = enginePrices();
  const records = 4 * CHILD_COUNT;
  const [l00, l01, l10, l11] = b.l1;
  const taskWithin = l11 / 4;
  const taskMiss = (l00 - e.decision) / 4;
  const taskCross = (l10 - e.decision - records * e.l1Load) / 4;
  const probeHarness = l01 - l11 - records * e.l1Persist;
  const childMiss = (taskMiss - taskWithin) / 4;
  const childCross = (taskCross - taskWithin) / 4;
  const [d00, d01, d10, d11] = [b.l2[0] - l00, b.l2[1] - l01, b.l2[2] - l10, b.l2[3] - l11];
  const level2Skip = e.compositeHitMemory - d11 / 4;
  const prices = {
    perTask: Object.fromEntries(Object.entries(b.memoryless).map(([id, bk]) => [id, (bk[0] + bk[1] + bk[2] + bk[3]) / 16])) as Record<string, number>,
    computeOnlyTask: (b.memoryless["L2-delegate-recompute"][0] + b.memoryless["L2-delegate-recompute"][1] + b.memoryless["L2-delegate-recompute"][2] + b.memoryless["L2-delegate-recompute"][3]) / 16,
    taskWithin, childMiss, childCross, probeHarness, level2Skip,
    compositeMiss: e.compositeMissMemory,
    compositeWithin: e.compositeHitMemory - level2Skip,
    compositeCross: e.compositeCrossMemory - level2Skip,
    ...e,
  };
  const integral = [taskWithin, childMiss, childCross, level2Skip, ...Object.values(prices.perTask)].every((value) => Number.isInteger(value));
  const reproduces = d00 === 4 * prices.compositeMiss && d01 === 4 * prices.compositeWithin + 4 * e.l2Persist && d10 === 4 * prices.compositeCross + 4 * e.l2Load && d11 === 4 * prices.compositeWithin
    && Object.values(b.memoryless).every((bk) => bk.every((value) => value === bk[0]));
  return { prices, admittedL1: integral && probeHarness > 0, admittedL2: integral && reproduces };
}

export type Prices = ReturnType<typeof calibratedPrices>["prices"];

/** Expected proxy numerator of a memory arm from its event counts. Returns the value and the operations spent. */
export function priceMemoryArm(c: EventCounts, p: Prices, recursion: boolean): { value: number; ops: number } {
  const terms: [number, number][] = [
    [c.computeOnlyTasks, p.computeOnlyTask], [c.reuseTasks, p.taskWithin], [c.childMiss, p.childMiss], [c.childCross, p.childCross], [c.childEvict, p.l1Evict],
    [c.decisions, p.decision], [c.l1Persist, p.l1Persist], [c.l1Load, p.l1Load], [c.l1Tomb, p.tombstone], [c.probeHarness, p.probeHarness],
  ];
  if (recursion) terms.push([c.compMiss, p.compositeMiss], [c.compWithin, p.compositeWithin], [c.compCross, p.compositeCross], [c.compEvict, p.compositeEvict], [c.l2Persist, p.l2Persist], [c.l2Load, p.l2Load], [c.l2Tomb, p.tombstone]);
  return { value: terms.reduce((sum, [n, price]) => sum + n * price, 0), ops: terms.length * 2 - 1 };
}
