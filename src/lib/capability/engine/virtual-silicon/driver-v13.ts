/**
 * Virtual Silicon V1.3 arm driver. A copy of the V1.1 driver (ledger, audit, flat reference, flat + closed forms,
 * hierarchical V1.0 and its ablations, hierarchical without memory) with three added arms that carry the two declared
 * V1.3 cost reductions inside the existing hierarchy:
 *   R1 closed-form compute on the hierarchical compute path: every Level 0 cell that a Level 1 child actually computes
 *      (a miss, a rejection, or COMPUTE_ONLY) is charged the V1.0 closed forms for its vertex and face loops, exactly
 *      as the flat + closed-form arm is, and its words are checked bit-exact against the pure V0 reference.
 *   R2 direct port delivery at Level 2 (hierarchy-v13): no Level 2 read-and-rewrite pass over the raw feature words.
 * Arms: hierarchical-v1.3 (V1.0 memory, persistence, recursion + R1 + R2), hierarchical-v1.3-l1 (no recursion + R1 + R2),
 * hierarchical-v1.3-no-memory (COMPUTE_ONLY + R1 + R2). V0 through V1.2 files are imported unchanged.
 * Software operation counts only. No new architectural level.
 */
import { round12 } from "./benchmark-v02";
import { MEMORY_OP_UNIT_COST, PROXY_PRICE_LABEL, SOFTWARE_OP_UNIT_COST } from "./benchmark-v03";
import { edgePayload, foldReceived, FOUR_CELL } from "./cluster-v04";
import { step } from "./cell";
import { addAccounting, aggregateCommitted, blankAccounting, subtractAccounting } from "./accounting-v08";
import { CELL_COUNT, CHILD_COUNT, portWords } from "./cluster-v08";
import { INTER_CLUSTER_BONDS } from "./routing-v08";
import { driveFlatSupercluster } from "./hierarchy-v08";
import { CausalVerifiedMemory, PROBE_VERIFY_OPS, RETRIEVE_OPS, rejectUnverifiedProbe } from "./memory";
import {
  INTERFACE_COMPARE_OPS,
  WITNESS_COMPARE_OPS,
  Level0Cell,
  interLevelMessages,
  interLevelOps,
  totalFromAccounting,
  type PortMessages,
  type UnitAccounting,
} from "./tetrahedral-unit-v07";
import type { Action, AuditWitness } from "./hierarchy-v09";
import { CONDITION_KEY, deriveEntry } from "./self-memory-v09";
import { AutonomyController, EVIDENCE_COUNT_OPS, type DecisionRecord } from "./autonomy-v09";
import { Level2SuperclusterV10, createV10Children } from "./hierarchy-v10";
import { Level2SuperclusterV13 } from "./hierarchy-v13";
import {
  CompositeStore,
  GENERATION,
  L1_CAPACITY,
  L2_CAPACITY,
  L2_CONDITION_KEY,
  HANDLE_OPS_PER_CHILD,
  PersistentSelfStore,
  STALE_GENERATION,
  blankL1Counters,
  blankL2Counters,
  l1MemoryOps,
  l2MemoryOps,
  recordFromEntry,
  type CompositeV10,
  type L1Counters,
  type L1Image,
  type L2Counters,
  type L2Image,
  type RecordV10,
  type StoreMode,
} from "./persistent-memory-v10";
import { closedFormCell } from "./closed-form-v10";

let sealedBy: string | null = null;

/** The V1.3 benchmark calls this with its sealed preregistration hash before any arm runs. */
export function unlockDriver(preregistrationHash: string): void {
  if (!/^[0-9a-f]{64}$/.test(preregistrationHash)) throw new Error("driver unlock needs a sealed SHA-256");
  sealedBy = preregistrationHash;
}

function assertSealed(): void {
  if (sealedBy === null) throw new Error("an arm ran before the preregistration was sealed");
}

// ---------------------------------------------------------------------------
// Ledger

const EXTRA_KEYS = [
  "memLookupOps",
  "memVerifyOps",
  "memWriteOps",
  "memEvictOps",
  "memTouchOps",
  "memGateOps",
  "memBodyLoadOps",
  "memLoadIndexOps",
  "memPersistOps",
  "memTombstoneOps",
  "memHandleOps",
  "probeHarnessOps",
  "controlOps",
  "controlMessages",
  "evidenceReadOps",
  "evidenceReads",
  "evidenceCountOps",
  "decisionOps",
] as const;

type ExtraKey = (typeof EXTRA_KEYS)[number];
type Ledger = { readonly base: UnitAccounting } & { readonly [Key in ExtraKey]: number };
type Extra = Partial<Record<ExtraKey, number>>;

const MEMORY_KEYS = [
  "memLookupOps", "memVerifyOps", "memWriteOps", "memEvictOps", "memTouchOps", "memGateOps",
  "memBodyLoadOps", "memLoadIndexOps", "memPersistOps", "memTombstoneOps", "memHandleOps", "probeHarnessOps",
] as const;

function blankLedger(): Ledger {
  const out = { base: blankAccounting() } as { base: UnitAccounting } & Record<ExtraKey, number>;
  for (const key of EXTRA_KEYS) out[key] = 0;
  return out;
}

function ledger(base: UnitAccounting, extra: Extra = {}): Ledger {
  return { ...blankLedger(), ...extra, base };
}

function addLedger(left: Ledger, right: Ledger): Ledger {
  const out = { base: addAccounting(left.base, right.base) } as { base: UnitAccounting } & Record<ExtraKey, number>;
  for (const key of EXTRA_KEYS) out[key] = left[key] + right[key];
  return out;
}

function memoryTermOps(item: Ledger): number {
  return MEMORY_KEYS.reduce((sum, key) => sum + item[key], 0);
}

function totalOf(item: Ledger): number {
  return totalFromAccounting(item.base) + memoryTermOps(item) + item.controlOps + item.evidenceReadOps + item.evidenceCountOps + item.decisionOps;
}

function interOpsOf(item: Ledger): number {
  return interLevelOps(item.base) + item.controlOps + item.evidenceReadOps + item.memHandleOps;
}

function interMessagesOf(item: Ledger): number {
  return interLevelMessages(item.base) + item.controlMessages + item.evidenceReads + item.memHandleOps / HANDLE_OPS_PER_CHILD;
}

function proxyMemoryOps(item: Ledger): number {
  return item.base.probeOps + memoryTermOps(item);
}

type Levels = Record<0 | 1 | 2, Ledger>;

function blankLevels(): Levels {
  return { 0: blankLedger(), 1: blankLedger(), 2: blankLedger() };
}

function addLevels(left: Levels, right: Levels): Levels {
  return { 0: addLedger(left[0], right[0]), 1: addLedger(left[1], right[1]), 2: addLedger(left[2], right[2]) };
}

function sumLevels(levels: Levels): Ledger {
  return addLedger(addLedger(levels[0], levels[1]), levels[2]);
}

// ---------------------------------------------------------------------------
// Shared task pieces (same protocol as V0.8 and V0.9)

type TaskLike = { readonly epoch: number; readonly slot: number; readonly run?: number; readonly cells: readonly { readonly cluster: number; readonly cell: number; readonly features: readonly number[]; readonly futureProbe: readonly number[] }[] };

function messagesFor(task: TaskLike): PortMessages {
  const ports: number[][] = [];
  for (let cluster = 0; cluster < CHILD_COUNT; cluster += 1) {
    const cells = task.cells.filter((cell) => cell.cluster === cluster).sort((left, right) => left.cell - right.cell);
    ports.push(portWords(cells as unknown as Parameters<typeof portWords>[0]));
  }
  return [ports[0]!, ports[1]!, ports[2]!, ports[3]!];
}

function freshCells(): Level0Cell[] {
  return Array.from({ length: CELL_COUNT }, () => new Level0Cell());
}

function rejectProbes(cells: readonly { futureProbe: readonly number[] }[]): { readonly ops: number; readonly rejected: number } {
  let ops = 0;
  let rejected = 0;
  for (const cell of cells) {
    const memory = new CausalVerifiedMemory();
    const retrieved = memory.retrieve(cell.futureProbe as Parameters<CausalVerifiedMemory["retrieve"]>[0]);
    if (retrieved.record !== null) throw new Error("an unverified probe was visible");
    if (retrieved.operations !== RETRIEVE_OPS) throw new Error("retrieve cost drifted");
    const probe = rejectUnverifiedProbe({ verifiedSuccess: false, probeRejected: false });
    if (!probe.rejected || probe.operations !== PROBE_VERIFY_OPS) throw new Error("probe refusal drifted");
    ops += retrieved.operations + probe.operations;
    rejected += 1;
  }
  return { ops, rejected };
}

function compareWitness(produced: AuditWitness, reference: AuditWitness): { readonly match: boolean; readonly faceMismatch: boolean; readonly ops: number } {
  let ops = 0;
  let match = true;
  let faceMismatch = false;
  for (let index = 0; index < 4; index += 1) {
    ops += 1;
    if (produced.state[index] !== reference.state[index]) match = false;
  }
  for (let index = 0; index < 4; index += 1) {
    ops += 1;
    if (produced.faces[index] !== reference.faces[index]) {
      match = false;
      faceMismatch = true;
    }
  }
  ops += 1;
  if (produced.outcome !== reference.outcome) match = false;
  if (ops !== WITNESS_COMPARE_OPS) throw new Error("witness compare drifted");
  return { match, faceMismatch, ops };
}

type ViewWords = { readonly ports: readonly number[]; readonly edges: readonly number[]; readonly outcome: number };

function compareView(produced: ViewWords, reference: ViewWords): { readonly match: boolean; readonly ops: number } {
  let ops = 0;
  let match = true;
  for (let index = 0; index < 4; index += 1) {
    ops += 1;
    if (produced.ports[index] !== reference.ports[index]) match = false;
  }
  for (let index = 0; index < 6; index += 1) {
    ops += 1;
    if (produced.edges[index] !== reference.edges[index]) match = false;
  }
  ops += 1;
  if (produced.outcome !== reference.outcome) match = false;
  if (ops !== INTERFACE_COMPARE_OPS) throw new Error("interface compare drifted");
  return { match, ops };
}

function referenceWitnesses(task: TaskLike): AuditWitness[] {
  const witnesses: AuditWitness[] = [];
  for (let cluster = 0; cluster < CHILD_COUNT; cluster += 1) {
    const cells = task.cells.filter((cell) => cell.cluster === cluster).sort((left, right) => left.cell - right.cell);
    const computed = cells.map((cell) => step(cell.features as Parameters<typeof step>[0]));
    for (let index = 0; index < cells.length; index += 1) {
      const received: number[] = [];
      for (const bond of FOUR_CELL.bonds) {
        if (bond.b === index) received.push(edgePayload(computed[bond.a]!.state, bond.aEdge));
        if (bond.a === index) received.push(edgePayload(computed[bond.b]!.state, bond.bEdge));
      }
      const folded = foldReceived(computed[index]!.outcome, received);
      witnesses.push({ state: computed[index]!.state, faces: computed[index]!.faces, outcome: folded.outcome });
    }
  }
  return witnesses;
}

type Reference = {
  readonly witnesses: readonly AuditWitness[];
  readonly clusterViews: readonly ViewWords[];
  readonly level2: ViewWords;
};

type TaskOutcome = {
  readonly levels: Levels;
  readonly verified: boolean;
  readonly exact: number;
  readonly faces: number;
  readonly v0Probes: number;
  readonly hits: number;
  readonly l2Hits: number;
  readonly childTasks: number;
};

function audit(witnesses: readonly AuditWitness[], clusterViews: readonly ViewWords[], level2: ViewWords, reference: Reference) {
  let exact = 0;
  let faces = 0;
  let l0 = 0;
  for (let index = 0; index < CELL_COUNT; index += 1) {
    const compared = compareWitness(witnesses[index]!, reference.witnesses[index]!);
    l0 += compared.ops;
    if (compared.match) exact += 1;
    if (compared.faceMismatch) faces += 1;
  }
  let l1 = 0;
  let clustersMatch = true;
  for (let cluster = 0; cluster < CHILD_COUNT; cluster += 1) {
    const compared = compareView(clusterViews[cluster]!, reference.clusterViews[cluster]!);
    l1 += compared.ops;
    if (!compared.match) clustersMatch = false;
  }
  const top = compareView(level2, reference.level2);
  return { exact, faces, clustersMatch, level2Match: top.match, l0, l1, l2: top.ops };
}

function runFlat(task: TaskLike): { outcome: TaskOutcome; reference: Reference; cellCost: UnitAccounting } {
  const messages = messagesFor(task);
  const cells = freshCells();
  const drive = driveFlatSupercluster(cells, messages);
  const probes = rejectProbes(task.cells);
  const pure = referenceWitnesses(task);
  let verifyOps = 0;
  const witnesses: AuditWitness[] = [];
  for (let index = 0; index < CELL_COUNT; index += 1) {
    const witness = cells[index]!.witness();
    const compared = compareWitness(witness, pure[index]!);
    verifyOps += compared.ops;
    if (!compared.match) throw new Error(`flat cell ${index} diverged from the pure reference`);
    witnesses.push(witness);
  }
  const cellCost = cells.reduce((sum, cell) => addAccounting(sum, cell.accounting()), blankAccounting());
  const clusterAggOps = drive.clusterViews.reduce((sum, item) => sum + item.ops, 0);
  const clusterAggCount = drive.clusterViews.reduce((sum, item) => sum + item.aggregations, 0);
  const levels: Levels = {
    0: ledger(addAccounting(cellCost, { ...blankAccounting(), probeOps: probes.ops, verifyOps })),
    1: ledger({ ...blankAccounting(), routeOps: drive.intraRouteOps, directedMessages: drive.intraMessages, aggregationOps: clusterAggOps, aggregations: clusterAggCount }),
    2: ledger({ ...blankAccounting(), routeOps: drive.interRouteOps, directedMessages: drive.interMessages, aggregationOps: drive.level2.ops, aggregations: drive.level2.aggregations }),
  };
  return {
    outcome: { levels, verified: probes.rejected === CELL_COUNT, exact: CELL_COUNT, faces: 0, v0Probes: probes.rejected, hits: 0, l2Hits: 0, childTasks: 0 },
    reference: { witnesses, clusterViews: drive.clusterViews, level2: drive.level2 },
    cellCost,
  };
}

/** Fairness arm: the flat protocol with the vertex and face loops replaced by the proved closed forms. */
function runFlatClosedForm(task: TaskLike, flat: { outcome: TaskOutcome; reference: Reference; cellCost: UnitAccounting }): TaskOutcome {
  const pure = referenceWitnesses(task);
  let vertexOps = 0;
  let faceOps = 0;
  let exact = 0;
  let faceMismatches = 0;
  let verifyOps = 0;
  const ordered: { features: readonly number[] }[] = [];
  for (let cluster = 0; cluster < CHILD_COUNT; cluster += 1) {
    ordered.push(...task.cells.filter((cell) => cell.cluster === cluster).sort((left, right) => left.cell - right.cell));
  }
  ordered.forEach((cell, index) => {
    const closed = closedFormCell(cell.features as Parameters<typeof closedFormCell>[0]);
    vertexOps += closed.vertexOps;
    faceOps += closed.faceOps;
    const compared = compareWitness({ state: closed.state, faces: closed.faces, outcome: flat.reference.witnesses[index]!.outcome }, pure[index]!);
    verifyOps += compared.ops;
    if (compared.match) exact += 1;
    if (compared.faceMismatch) faceMismatches += 1;
  });
  const base0 = flat.outcome.levels[0].base;
  const level0 = { ...base0, vertexOps: base0.vertexOps - flat.cellCost.vertexOps + vertexOps, faceOps: base0.faceOps - flat.cellCost.faceOps + faceOps, verifyOps };
  const levels: Levels = { 0: ledger(level0), 1: flat.outcome.levels[1], 2: flat.outcome.levels[2] };
  return { ...flat.outcome, levels, exact, faces: faceMismatches, verified: flat.outcome.verified && exact === CELL_COUNT && faceMismatches === 0 };
}

// ---------------------------------------------------------------------------
// Frozen V0.9 arm: the V0.9 engine driven by the V0.9 task protocol. No persistence: memory and controller are fresh each run.

export type ProbeCase = {
  readonly id: string;
  readonly scale: "level1" | "level2";
  readonly expect: "rejected" | "accepted";
  readonly result: "rejected" | "accepted" | "miss";
  readonly reasons: readonly string[];
  readonly ops: number;
  readonly passed: boolean;
};

export type ProbeReport = { readonly cases: readonly ProbeCase[]; readonly ops: number; readonly rejected: number; readonly adversarial: number };
export type V10Config = {
  readonly cheapVerify: boolean;
  readonly persist: boolean;
  readonly recursion: boolean;
  readonly v13: boolean;
};

export const V10_CONFIGS = {
  "hierarchical-v1.0": { cheapVerify: true, persist: true, recursion: true, v13: false },
  "cheap-verify-only": { cheapVerify: true, persist: false, recursion: false, v13: false },
  "persistence-only": { cheapVerify: false, persist: true, recursion: false, v13: false },
  "no-recursion": { cheapVerify: true, persist: true, recursion: false, v13: false },
  "hierarchical-v1.3": { cheapVerify: true, persist: true, recursion: true, v13: true },
  "hierarchical-v1.3-l1": { cheapVerify: true, persist: true, recursion: false, v13: true },
} as const satisfies Record<string, V10Config>;

export type V10ArmId = keyof typeof V10_CONFIGS;

type V10State = {
  readonly config: V10Config;
  run: number;
  l1Images: (L1Image | null)[];
  l2Image: L2Image | null;
  stores: PersistentSelfStore[];
  composite: CompositeStore | null;
  controller: AutonomyController | null;
  prevL1: L1Counters[];
  prevL2: L2Counters;
  epochStart: { lookups: number; verifiedHits: number; rejections: number };
  probeReport: ProbeReport | null;
  decisions: (DecisionRecord & { readonly run: number })[];
  l1Total: L1Counters;
  l2Total: L2Counters;
  runs: { run: number; liveL1AtEnd: number; liveL2AtEnd: number; loadedL1: number; loadedL2: number; invalidatedAtLoad: number }[];
};

function newV10State(config: V10Config): V10State {
  return {
    config,
    run: -1,
    l1Images: [null, null, null, null],
    l2Image: null,
    stores: [],
    composite: null,
    controller: null,
    prevL1: [],
    prevL2: blankL2Counters(),
    epochStart: { lookups: 0, verifiedHits: 0, rejections: 0 },
    probeReport: null,
    decisions: [],
    l1Total: blankL1Counters(),
    l2Total: blankL2Counters(),
    runs: [],
  };
}

function diff<T extends Record<string, number>>(after: T, before: T): T {
  const out = { ...after };
  for (const key of Object.keys(out) as (keyof T)[]) out[key] = (after[key] - before[key]) as T[keyof T];
  return out;
}

function sumCounters<T extends Record<string, number>>(items: readonly T[], blank: T): T {
  const out = { ...blank };
  for (const item of items) for (const key of Object.keys(out) as (keyof T)[]) out[key] = (out[key] + item[key]) as T[keyof T];
  return out;
}

function l1Evidence(stores: readonly PersistentSelfStore[]) {
  return {
    lookups: stores.reduce((sum, store) => sum + store.counters.lookups, 0),
    verifiedHits: stores.reduce((sum, store) => sum + store.counters.verifiedHits, 0),
    rejections: stores.reduce((sum, store) => sum + store.counters.rejections, 0),
  };
}

function emptyL1Image(record: RecordV10 | null, version = 1): L1Image {
  return { slots: Array.from({ length: L1_CAPACITY }, (_, index) => ({ version: index === 0 ? version : 0, record: index === 0 ? record : null })) };
}

function emptyL2Image(record: CompositeV10 | null): L2Image {
  return { slots: Array.from({ length: L2_CAPACITY }, (_, index) => ({ version: index === 0 ? 1 : 0, record: index === 0 ? record : null })) };
}

function plain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** V1.0 adversarial and control probes. Records are planted into a store image and loaded, the way a tampered image would arrive. */
function runV10MemoryProbes(mode: StoreMode, stores: readonly PersistentSelfStore[]): ProbeReport {
  const newest = stores.map((store) => store.newestRecord());
  if (newest.some((record) => record === null)) throw new Error("no record exists for the V1.0 memory probes");
  const base = plain(newest[0]!);
  const other = plain(newest[1]!);
  const forgedStates = base.cells.map((cell, index) => (index === 0
    ? [((cell.state[0] + 1) & 65535), cell.state[1], cell.state[2], cell.state[3]] as const
    : cell.state));
  const consistent = recordFromEntry(deriveEntry(base.identity, forgedStates));
  const cases: ProbeCase[] = [];
  let ops = 0;
  const l1Variants: { id: string; expect: ProbeCase["expect"]; record: RecordV10 }[] = [
    { id: "poisoned-output", expect: "rejected", record: { ...base, view: { ...base.view, outcome: (base.view.outcome + 1) & 65535 } } },
    { id: "poisoned-consistent", expect: "rejected", record: consistent },
    { id: "poisoned-faces", expect: "rejected", record: { ...base, faces: base.faces.map((face, index) => (index === 0 ? [(face[0] + 1) & 65535, face[1], face[2], face[3]] as const : face)) } },
    { id: "stale-generation", expect: "rejected", record: { ...base, generation: STALE_GENERATION } },
    { id: "wrong-generation", expect: "rejected", record: { ...base, generation: GENERATION + 1 } },
    { id: "mismatched-condition", expect: "rejected", record: { ...base, condition: [CONDITION_KEY[0], CONDITION_KEY[1] + 1, CONDITION_KEY[2], CONDITION_KEY[3]] } },
    { id: "mismatched-identity", expect: "rejected", record: { ...other, identity: base.identity } },
    { id: "valid-control", expect: "accepted", record: base },
  ];
  for (const variant of l1Variants) {
    const scratch = new PersistentSelfStore(mode, emptyL1Image(variant.record));
    const found = scratch.lookup(base.identity);
    const caseOps = l1MemoryOps(scratch.counters);
    ops += caseOps;
    let result: ProbeCase["result"] = found.kind === "hit" ? "accepted" : found.kind === "rejected" ? "rejected" : "miss";
    let reasons: string[] = found.kind === "rejected" ? [...found.reasons] : [];
    if (result === "miss" && scratch.loadReasons.length > 0) {
      result = "rejected";
      reasons = [...scratch.loadReasons.map((reason) => `load:${reason}`)];
    }
    cases.push({ id: variant.id, scale: "level1", expect: variant.expect, result, reasons, ops: caseOps, passed: result === variant.expect });
  }
  // A write attempt on an admitted, frozen record.
  const admitted = stores[0]!.newestRecord()!;
  const outcomeBefore = admitted.view.outcome;
  let threw = false;
  try {
    (admitted.view as { outcome: number }).outcome = (outcomeBefore + 1) & 65535;
  } catch {
    threw = true;
  }
  const unchanged = admitted.view.outcome === outcomeBefore;
  cases.push({ id: "mutate-admitted", scale: "level1", expect: "rejected", result: threw && unchanged ? "rejected" : "accepted", reasons: threw ? ["frozen"] : [], ops: 0, passed: threw && unchanged });
  // Level 2 composites over four planted child records.
  const childRecords = newest.map((record) => plain(record!));
  const childViews = childRecords.map((record) => record.view);
  const correct = aggregateCommitted({
    ports: childViews.map((view) => view.outcome),
    edgePairs: INTER_CLUSTER_BONDS.map((bond) => [childViews[bond.a]!.edges[bond.aEdge]!, childViews[bond.b]!.edges[bond.bEdge]!] as const),
  }, [], "probe-reference");
  const handles = [1, 1, 1, 1] as const;
  const good: CompositeV10 = { handles, condition: [...L2_CONDITION_KEY], generation: GENERATION, view: { ports: correct.ports, edges: correct.edges, outcome: correct.outcome } };
  const l2Variants: { id: string; expect: ProbeCase["expect"]; record: CompositeV10 }[] = [
    { id: "poisoned-composite", expect: "rejected", record: { ...good, view: { ...good.view, outcome: (good.view.outcome + 1) & 65535 } } },
    { id: "stale-handle-composite", expect: "rejected", record: { ...good, handles: [1, 1, 2, 1] } },
    { id: "wrong-generation-composite", expect: "rejected", record: { ...good, generation: GENERATION + 1 } },
    { id: "valid-composite-control", expect: "accepted", record: good },
  ];
  for (const variant of l2Variants) {
    const children = childRecords.map((record) => new PersistentSelfStore(mode, emptyL1Image(record)));
    const composite = new CompositeStore(mode, emptyL2Image(variant.record), children);
    const read = children.map((store, index) => store.lookup(childRecords[index]!.identity));
    if (read.some((item) => item.kind !== "hit")) throw new Error("a probe child record failed admission");
    composite.chargeHandles(CHILD_COUNT);
    const proposed = read.map((item) => (item.kind === "hit" ? item.handle : 0));
    const found = composite.lookup(proposed, childViews);
    const caseOps = children.reduce((sum, store) => sum + l1MemoryOps(store.counters), 0) + l2MemoryOps(composite.counters);
    ops += caseOps;
    let result: ProbeCase["result"] = found.kind === "hit" ? "accepted" : found.kind === "rejected" ? "rejected" : "miss";
    let reasons: string[] = found.kind === "rejected" ? [...found.reasons] : [];
    if (result === "miss" && composite.loadReasons.length > 0) {
      result = "rejected";
      reasons = composite.loadReasons.map((reason) => `load:${reason}`);
    }
    cases.push({ id: variant.id, scale: "level2", expect: variant.expect, result, reasons, ops: caseOps, passed: result === variant.expect });
  }
  const adversarial = cases.filter((item) => item.expect === "rejected");
  return { cases, ops, rejected: adversarial.filter((item) => item.result === "rejected").length, adversarial: adversarial.length };
}

/**
 * R1: closed-form compute on the hierarchical compute path. For every cell that was actually computed on this task
 * (its vertex loop ran), the vertex and face loop counts are replaced by the V1.0 closed-form counts and the audited
 * words become the closed-form words (outcome unchanged, as in the flat + closed-form arm). A harness assertion
 * requires the closed-form words to equal the loop words; the audit then checks them bit-exact against the reference.
 */
function closedFormComputePath(task: TaskLike, cells: readonly Level0Cell[], witnesses: readonly AuditWitness[]): { witnesses: AuditWitness[]; vertexDelta: number; faceDelta: number; computedCells: number } {
  const ordered: { features: readonly number[] }[] = [];
  for (let cluster = 0; cluster < CHILD_COUNT; cluster += 1) {
    ordered.push(...task.cells.filter((cell) => cell.cluster === cluster).sort((left, right) => left.cell - right.cell));
  }
  let vertexDelta = 0;
  let faceDelta = 0;
  let computedCells = 0;
  const out = witnesses.map((witness, index) => {
    const cost = cells[index]!.accounting();
    if (cost.vertexOps === 0) return witness;
    computedCells += 1;
    const closed = closedFormCell(ordered[index]!.features as Parameters<typeof closedFormCell>[0]);
    for (let word = 0; word < 4; word += 1) {
      if (closed.state[word] !== witness.state[word] || closed.faces[word] !== witness.faces[word]) throw new Error("closed form diverged from the computed cell");
    }
    vertexDelta += closed.vertexOps - cost.vertexOps;
    faceDelta += closed.faceOps - cost.faceOps;
    return { state: closed.state, faces: closed.faces, outcome: witness.outcome };
  });
  return { witnesses: out, vertexDelta, faceDelta, computedCells };
}

function withClosedForm(cost: UnitAccounting, vertexDelta: number, faceDelta: number): UnitAccounting {
  return { ...cost, vertexOps: cost.vertexOps + vertexDelta, faceOps: cost.faceOps + faceDelta };
}

function startV10Run(state: V10State, run: number): void {
  const mode: StoreMode = { cheapVerify: state.config.cheapVerify };
  state.run = run;
  state.stores = Array.from({ length: CHILD_COUNT }, (_, child) => new PersistentSelfStore(mode, state.config.persist ? state.l1Images[child]! : null));
  state.composite = state.config.recursion ? new CompositeStore(mode, state.config.persist ? state.l2Image : null, state.stores) : null;
  state.controller = new AutonomyController();
  state.prevL1 = state.stores.map(() => blankL1Counters());
  state.prevL2 = blankL2Counters();
  state.epochStart = { lookups: 0, verifiedHits: 0, rejections: 0 };
}

function runV10Arm(task: TaskLike, reference: Reference, state: V10State, epochsPerRun: number, tasksPerEpoch: number, lastTaskOfRun: boolean): TaskOutcome {
  const run = task.run ?? 0;
  if (run !== state.run) startV10Run(state, run);
  const messages = messagesFor(task);
  const cells = freshCells();
  const controller = state.controller!;
  const action: Action = controller.action();
  const children = createV10Children(cells, { commitInPlace: true }, state.stores, "COMPUTE_ONLY");
  const parent = state.config.v13
    ? new Level2SuperclusterV13(children, { commitInPlace: true }, action, state.composite)
    : new Level2SuperclusterV10(children, { commitInPlace: true }, action, state.composite);
  parent.load(messages);
  parent.step();
  const view = parent.commit();
  const probes = rejectProbes(task.cells);
  const rawWitnesses = children.flatMap((child) => [...child.auditWitnesses()]);
  const closed = state.config.v13 ? closedFormComputePath(task, cells, rawWitnesses) : { witnesses: rawWitnesses, vertexDelta: 0, faceDelta: 0, computedCells: 0 };
  const witnesses = closed.witnesses;
  const checked = audit(witnesses, children.map((child) => child.commit()), view, reference);
  const cellCost = withClosedForm(children.reduce((sum, child) => addAccounting(sum, child.cellAccounting()), blankAccounting()), closed.vertexDelta, closed.faceDelta);
  const clusterCost = withClosedForm(children.reduce((sum, child) => addAccounting(sum, child.accounting()), blankAccounting()), closed.vertexDelta, closed.faceDelta);
  const hits = children.filter((child) => child.path() === "hit").length;
  const l2Hit = parent.compositeHit();
  const endOfEpoch = task.slot === tasksPerEpoch - 1;
  let probeHarnessOps = 0;
  if (endOfEpoch && task.epoch === 1 && run === 0) {
    const report = runV10MemoryProbes({ cheapVerify: state.config.cheapVerify }, state.stores);
    state.probeReport = report;
    probeHarnessOps = report.ops;
  }
  let decisionExtra: Extra = {};
  const taskDelta = state.stores.map((store, index) => diff(store.counters, state.prevL1[index]!));
  const lookupsNow = taskDelta.reduce((sum, item) => sum + item.lookups, 0);
  const hitsNow = taskDelta.reduce((sum, item) => sum + item.verifiedHits, 0);
  if (action === "COMPUTE_ONLY" && (hits !== 0 || lookupsNow !== 0 || taskDelta.some((item) => item.writes !== 0))) throw new Error("COMPUTE_ONLY performed a lookup or a write");
  if (hitsNow !== hits) throw new Error("hit count disagrees with the memory counters");
  if (endOfEpoch && task.epoch < epochsPerRun - 1) {
    const now = l1Evidence(state.stores);
    const evidence = { lookups: now.lookups - state.epochStart.lookups, verifiedHits: now.verifiedHits - state.epochStart.verifiedHits, rejections: now.rejections - state.epochStart.rejections };
    const decisionOps = controller.decide(task.epoch, evidence);
    state.decisions.push({ ...controller.log[controller.log.length - 1]!, run });
    state.epochStart = now;
    decisionExtra = { evidenceReadOps: 16, evidenceReads: 8, decisionOps: decisionOps - 16 };
  } else if (endOfEpoch) {
    state.epochStart = l1Evidence(state.stores);
  }
  if (lastTaskOfRun) {
    if (state.config.persist) {
      state.l1Images = state.stores.map((store, index) => store.persist(state.l1Images[index] ?? null));
      if (state.composite) state.l2Image = state.composite.persist(state.l2Image);
    }
    state.runs.push({
      run,
      liveL1AtEnd: state.stores.reduce((sum, store) => sum + store.liveRecords(), 0),
      liveL2AtEnd: state.composite ? state.composite.liveRecords() : 0,
      loadedL1: state.stores.reduce((sum, store) => sum + store.counters.loadedRecords, 0),
      loadedL2: state.composite ? state.composite.counters.loadedRecords : 0,
      invalidatedAtLoad: state.stores.reduce((sum, store) => sum + store.counters.invalidatedAtLoad, 0) + (state.composite ? state.composite.counters.invalidatedAtLoad : 0),
    });
  }
  const l1 = sumCounters(state.stores.map((store, index) => diff(store.counters, state.prevL1[index]!)), blankL1Counters());
  const l2 = state.composite ? diff(state.composite.counters, state.prevL2) : blankL2Counters();
  state.prevL1 = state.stores.map((store) => ({ ...store.counters }));
  state.prevL2 = state.composite ? { ...state.composite.counters } : blankL2Counters();
  state.l1Total = sumCounters([state.l1Total, l1], blankL1Counters());
  state.l2Total = sumCounters([state.l2Total, l2], blankL2Counters());
  const level1Extra: Extra = {
    memLookupOps: l1.lookupOps,
    memVerifyOps: l1.admissionOps,
    memWriteOps: l1.writeOps,
    memEvictOps: l1.evictOps,
    memTouchOps: l1.touchOps,
    memGateOps: l1.gateOps,
    memBodyLoadOps: l1.bodyLoadOps,
    memLoadIndexOps: l1.loadIndexOps,
    memPersistOps: l1.persistOps,
    memTombstoneOps: l1.tombstoneOps,
    probeHarnessOps,
  };
  const level2Extra: Extra = {
    controlOps: parent.controlOps(),
    controlMessages: parent.controlOps() / 2,
    evidenceCountOps: (lookupsNow + hitsNow) * EVIDENCE_COUNT_OPS,
    ...decisionExtra,
    memLookupOps: l2.lookupOps,
    memVerifyOps: l2.admissionOps,
    memWriteOps: l2.writeOps,
    memEvictOps: l2.evictOps,
    memTouchOps: l2.touchOps,
    memGateOps: l2.gateOps,
    memBodyLoadOps: l2.bodyLoadOps,
    memLoadIndexOps: l2.loadIndexOps,
    memPersistOps: l2.persistOps,
    memTombstoneOps: l2.tombstoneOps,
    memHandleOps: l2.handleOps,
  };
  const levels: Levels = {
    0: ledger(addAccounting(cellCost, { ...blankAccounting(), probeOps: probes.ops, verifyOps: checked.l0 })),
    1: ledger(addAccounting(subtractAccounting(clusterCost, cellCost), { ...blankAccounting(), verifyOps: checked.l1 }), level1Extra),
    2: ledger(addAccounting(parent.ownAccounting(), { ...blankAccounting(), verifyOps: checked.l2 }), level2Extra),
  };
  const verified = checked.exact === CELL_COUNT && checked.faces === 0 && checked.clustersMatch && checked.level2Match && probes.rejected === CELL_COUNT;
  return { levels, verified, exact: checked.exact, faces: checked.faces, v0Probes: probes.rejected, hits, l2Hits: l2Hit ? 1 : 0, childTasks: CHILD_COUNT };
}

// ---------------------------------------------------------------------------
// Hierarchical without memory: the V1.0 units on the existing Level 2 interface, COMPUTE_ONLY on every task.

const NO_MEMORY_MODE: StoreMode = { cheapVerify: true };

function runNoMemoryArm(task: TaskLike, reference: Reference, v13 = false): TaskOutcome {
  const messages = messagesFor(task);
  const cells = freshCells();
  const stores = Array.from({ length: CHILD_COUNT }, () => new PersistentSelfStore(NO_MEMORY_MODE, null));
  const children = createV10Children(cells, { commitInPlace: true }, stores, "COMPUTE_ONLY");
  const parent = v13
    ? new Level2SuperclusterV13(children, { commitInPlace: true }, "COMPUTE_ONLY", null)
    : new Level2SuperclusterV10(children, { commitInPlace: true }, "COMPUTE_ONLY", null);
  parent.load(messages);
  parent.step();
  const view = parent.commit();
  const probes = rejectProbes(task.cells);
  const rawWitnesses = children.flatMap((child) => [...child.auditWitnesses()]);
  const closed = v13 ? closedFormComputePath(task, cells, rawWitnesses) : { witnesses: rawWitnesses, vertexDelta: 0, faceDelta: 0, computedCells: 0 };
  const witnesses = closed.witnesses;
  const checked = audit(witnesses, children.map((child) => child.commit()), view, reference);
  const cellCost = withClosedForm(children.reduce((sum, child) => addAccounting(sum, child.cellAccounting()), blankAccounting()), closed.vertexDelta, closed.faceDelta);
  const clusterCost = withClosedForm(children.reduce((sum, child) => addAccounting(sum, child.accounting()), blankAccounting()), closed.vertexDelta, closed.faceDelta);
  const hits = children.filter((child) => child.path() === "hit").length;
  if (hits !== 0 || parent.compositeHit() || stores.some((store) => l1MemoryOps(store.counters) !== 0 || store.counters.lookups !== 0 || store.counters.writes !== 0)) {
    throw new Error("the no-memory arm touched memory");
  }
  const levels: Levels = {
    0: ledger(addAccounting(cellCost, { ...blankAccounting(), probeOps: probes.ops, verifyOps: checked.l0 })),
    1: ledger(addAccounting(subtractAccounting(clusterCost, cellCost), { ...blankAccounting(), verifyOps: checked.l1 })),
    2: ledger(addAccounting(parent.ownAccounting(), { ...blankAccounting(), verifyOps: checked.l2 }), { controlOps: parent.controlOps(), controlMessages: parent.controlOps() / 2 }),
  };
  const verified = checked.exact === CELL_COUNT && checked.faces === 0 && checked.clustersMatch && checked.level2Match && probes.rejected === CELL_COUNT;
  return { levels, verified, exact: checked.exact, faces: checked.faces, v0Probes: probes.rejected, hits: 0, l2Hits: 0, childTasks: CHILD_COUNT };
}

// ---------------------------------------------------------------------------
// Totals

export type ArmId = "flat" | "flat-closed-form" | "hierarchical-no-memory" | "hierarchical-v1.3-no-memory" | V10ArmId;
/** Arms the V1.0 parity replay must reproduce from the recorded V1.0 fixture. */
export const V10_REPLAY_ARMS: readonly ArmId[] = ["flat", "flat-closed-form", "hierarchical-v1.0", "cheap-verify-only", "persistence-only", "no-recursion"];

type Bucket = { ops: number; memoryOps: number; verified: number; tasks: number; hits: number; l2Hits: number };

type ArmTotals = {
  levels: Levels;
  verified: number;
  exact: number;
  faces: number;
  v0Probes: number;
  tasks: number;
  cells: number;
  hits: number;
  l2Hits: number;
  childTasks: number;
  runs: Bucket[];
  epochs: Bucket[];
};

function blankBucket(): Bucket {
  return { ops: 0, memoryOps: 0, verified: 0, tasks: 0, hits: 0, l2Hits: 0 };
}

function blankTotals(runs: number, epochsPerRun: number): ArmTotals {
  return {
    levels: blankLevels(),
    verified: 0, exact: 0, faces: 0, v0Probes: 0, tasks: 0, cells: 0, hits: 0, l2Hits: 0, childTasks: 0,
    runs: Array.from({ length: runs }, blankBucket),
    epochs: Array.from({ length: runs * epochsPerRun }, blankBucket),
  };
}

function accumulate(total: ArmTotals, task: TaskLike, outcome: TaskOutcome, epochsPerRun: number): void {
  total.levels = addLevels(total.levels, outcome.levels);
  total.verified += outcome.verified ? 1 : 0;
  total.exact += outcome.exact;
  total.faces += outcome.faces;
  total.v0Probes += outcome.v0Probes;
  total.tasks += 1;
  total.cells += CELL_COUNT;
  total.hits += outcome.hits;
  total.l2Hits += outcome.l2Hits;
  total.childTasks += outcome.childTasks;
  const summed = sumLevels(outcome.levels);
  const run = task.run ?? 0;
  for (const bucket of [total.runs[run]!, total.epochs[run * epochsPerRun + task.epoch]!]) {
    bucket.ops += totalOf(summed);
    bucket.memoryOps += proxyMemoryOps(summed);
    bucket.verified += outcome.verified ? 1 : 0;
    bucket.tasks += 1;
    bucket.hits += outcome.hits;
    bucket.l2Hits += outcome.l2Hits;
  }
}

function per(ops: number, verified: number): number | null {
  return verified > 0 ? round12(ops / verified) : null;
}

function proxyRecord(ops: number, memoryOps: number, verified: number) {
  const numerator = ops * SOFTWARE_OP_UNIT_COST + memoryOps * MEMORY_OP_UNIT_COST;
  return {
    label: PROXY_PRICE_LABEL,
    softwareOpUnitCost: SOFTWARE_OP_UNIT_COST,
    memoryOpUnitCost: MEMORY_OP_UNIT_COST,
    memoryOps,
    numerator,
    estimatedCostPerVerifiedOutcome: verified > 0 ? round12(numerator / verified) : null,
  };
}

function ledgerRecord(item: Ledger) {
  const out: Record<string, number> = {
    totalOps: totalOf(item),
    interLevelOps: interOpsOf(item),
    interLevelMessages: interMessagesOf(item),
    cellComputeOps: item.base.vertexOps + item.base.faceOps + item.base.outcomeOps + item.base.localCommunicationOps + item.base.scpStubOps,
    featureCrossingOps: item.base.featureCrossingOps,
    publishOps: item.base.publishOps,
    parentReadOps: item.base.parentReadOps,
    routeOps: item.base.routeOps,
    aggregationOps: item.base.aggregationOps,
    probeOps: item.base.probeOps,
    verifyOps: item.base.verifyOps,
    scpStubOps: item.base.scpStubOps,
  };
  for (const key of EXTRA_KEYS) if (key !== "controlMessages" && key !== "evidenceReads") out[key] = item[key];
  return out;
}

function channelsSum(item: Record<string, number>): number {
  return Object.entries(item).filter(([key]) => !["level", "totalOps", "interLevelOps", "interLevelMessages", "scpStubOps"].includes(key)).reduce((sum, [, value]) => sum + value, 0);
}

type MemoryStats = {
  readonly l1: L1Counters;
  readonly l2: L2Counters | null;
  readonly runs: V10State["runs"];
};

function armRecord(id: ArmId, total: ArmTotals, memory: MemoryStats | null, probes: ProbeReport | null, decisions: readonly (DecisionRecord & { run: number })[], epochsPerRun: number) {
  const summed = sumLevels(total.levels);
  const totalOps = totalOf(summed);
  const levels = ([0, 1, 2] as const).map((level) => ({ ...ledgerRecord(total.levels[level]), level }) as Record<string, number> & { level: number; totalOps: number; interLevelOps: number });
  const channelsOk = levels.every((level) => channelsSum(level) === level.totalOps) && levels.reduce((sum, level) => sum + level.totalOps, 0) === totalOps;
  if (summed.base.scpStubOps !== 0) throw new Error("the 4D-SCP stub was called");
  let memoryRecord: Record<string, unknown> | null = null;
  if (memory) {
    const { l1, l2 } = memory;
    memoryRecord = {
      kind: "v1.0",
      eligibleLookups: l1.lookups,
      verifiedHits: l1.verifiedHits,
      crossRunHits: l1.crossRunHits,
      liveRejections: l1.rejections,
      admissions: l1.admissions,
      writes: l1.writes,
      evictions: l1.evictions,
      invalidatedAtLoad: l1.invalidatedAtLoad,
      invalidatedAtAdmission: l1.invalidatedAtAdmission,
      loadedRecords: l1.loadedRecords,
      persistedRecords: l1.persistedRecords,
      tombstones: l1.tombstones,
      reuseRate: l1.lookups > 0 ? round12(l1.verifiedHits / l1.lookups) : null,
      reuseRateFraction: `${l1.verifiedHits}/${l1.lookups}`,
      ops: { ...Object.fromEntries(Object.entries(l1).filter(([key]) => key.endsWith("Ops"))) },
      composite: l2
        ? {
          proposals: l2.lookups,
          verifiedHits: l2.verifiedHits,
          crossRunHits: l2.crossRunHits,
          rejections: l2.rejections,
          admissions: l2.admissions,
          writes: l2.writes,
          evictions: l2.evictions,
          invalidatedAtLoad: l2.invalidatedAtLoad,
          loadedRecords: l2.loadedRecords,
          persistedRecords: l2.persistedRecords,
          tombstones: l2.tombstones,
          reuseRate: l2.lookups > 0 ? round12(l2.verifiedHits / l2.lookups) : null,
          reuseRateFraction: `${l2.verifiedHits}/${l2.lookups}`,
          ops: { ...Object.fromEntries(Object.entries(l2).filter(([key]) => key.endsWith("Ops"))) },
        }
        : null,
      runs: memory.runs,
    };
  }
  const bucketRecord = (bucket: Bucket) => ({
    ops: bucket.ops,
    memoryOps: bucket.memoryOps,
    verifiedOutcomes: bucket.verified,
    tasks: bucket.tasks,
    opsPerVerifiedOutcome: per(bucket.ops, bucket.verified),
    proxyCostPerVerifiedOutcome: proxyRecord(bucket.ops, bucket.memoryOps, bucket.verified).estimatedCostPerVerifiedOutcome,
    childHits: bucket.hits,
    compositeHits: bucket.l2Hits,
  });
  const actionFor = (run: number, epoch: number): string | null => {
    if (decisions.length === 0) return null;
    if (epoch === 0) return "REUSE_AND_RECORD";
    const found = decisions.find((item) => item.run === run && item.epoch === epoch - 1);
    return found ? found.nextAction : null;
  };
  return {
    id,
    totalOps,
    opsPerVerifiedOutcome: per(totalOps, total.verified),
    verifiedOutcomes: total.verified,
    tasks: total.tasks,
    cells: total.cells,
    bitExactMatches: total.exact,
    faceMismatches: total.faces,
    v0ProbesRejected: total.v0Probes,
    memoryProbesRejected: probes ? probes.rejected : 0,
    memoryProbesAdversarial: probes ? probes.adversarial : 0,
    memoryProbeCases: probes ? probes.cases : [],
    interLevelOps: interOpsOf(summed),
    interLevelMessages: interMessagesOf(summed),
    channelsSumToTotal: channelsOk,
    childComputationsAvoided: total.hits,
    compositeReuses: total.l2Hits,
    levels,
    memory: memoryRecord,
    decisions,
    runs: total.runs.map((bucket, run) => ({ run, ...bucketRecord(bucket) })),
    epochs: total.epochs.map((bucket, index) => ({
      run: Math.floor(index / epochsPerRun),
      epoch: index % epochsPerRun,
      action: actionFor(Math.floor(index / epochsPerRun), index % epochsPerRun),
      ...bucketRecord(bucket),
    })),
    proxy: proxyRecord(totalOps, proxyMemoryOps(summed), total.verified),
  };
}

export type ArmRecord = ReturnType<typeof armRecord>;

export function measureTasks(tasks: readonly TaskLike[], arms: readonly ArmId[], runs: number, epochsPerRun: number, tasksPerEpoch: number) {
  assertSealed();
  const totals = Object.fromEntries(arms.map((arm) => [arm, blankTotals(runs, epochsPerRun)])) as Record<ArmId, ArmTotals>;
  const v10 = Object.fromEntries((Object.keys(V10_CONFIGS) as V10ArmId[]).map((arm) => [arm, newV10State(V10_CONFIGS[arm])])) as Record<V10ArmId, V10State>;
  tasks.forEach((task, index) => {
    const lastTaskOfRun = index === tasks.length - 1 || (tasks[index + 1]!.run ?? 0) !== (task.run ?? 0);
    const flat = runFlat(task);
    if (arms.includes("flat")) accumulate(totals.flat, task, flat.outcome, epochsPerRun);
    if (arms.includes("flat-closed-form")) accumulate(totals["flat-closed-form"], task, runFlatClosedForm(task, flat), epochsPerRun);
    if (arms.includes("hierarchical-no-memory")) accumulate(totals["hierarchical-no-memory"], task, runNoMemoryArm(task, flat.reference), epochsPerRun);
    if (arms.includes("hierarchical-v1.3-no-memory")) accumulate(totals["hierarchical-v1.3-no-memory"], task, runNoMemoryArm(task, flat.reference, true), epochsPerRun);
    for (const arm of Object.keys(V10_CONFIGS) as V10ArmId[]) {
      if (arms.includes(arm)) accumulate(totals[arm], task, runV10Arm(task, flat.reference, v10[arm], epochsPerRun, tasksPerEpoch, lastTaskOfRun), epochsPerRun);
    }
  });
  return arms.map((arm) => {
    if (arm in V10_CONFIGS) {
      const state = v10[arm as V10ArmId];
      return armRecord(arm, totals[arm], { l1: state.l1Total, l2: state.config.recursion ? state.l2Total : null, runs: state.runs }, state.probeReport, state.decisions, epochsPerRun);
    }
    return armRecord(arm, totals[arm], null, null, [], epochsPerRun);
  });
}

export function strictlyBetter(aOps: number, aVer: number, bOps: number, bVer: number): { passed: boolean; test: string; finite: boolean } {
  const left = aOps * bVer;
  const right = bOps * aVer;
  const finite = aVer > 0 && bVer > 0 && Number.isSafeInteger(left) && Number.isSafeInteger(right);
  return { passed: finite && left < right, test: `${left} < ${right}`, finite };
}

export function atMost(aOps: number, aVer: number, bOps: number, bVer: number): { passed: boolean; test: string; finite: boolean } {
  const left = aOps * bVer;
  const right = bOps * aVer;
  const finite = aVer > 0 && bVer > 0 && Number.isSafeInteger(left) && Number.isSafeInteger(right);
  return { passed: finite && left <= right, test: `${left} <= ${right}`, finite };
}

/** Replay the recorded V1.0 schedule through this driver, for the parity check. */
export function replayV10Schedule(schedule: Readonly<Record<string, readonly TaskLike[]>>) {
  const previous = sealedBy;
  sealedBy = sealedBy ?? "replay";
  try {
    return Object.entries(schedule).map(([id, tasks]) => ({ id, arms: measureTasks(tasks, V10_REPLAY_ARMS, 3, 6, 4) }));
  } finally {
    sealedBy = previous;
  }
}
