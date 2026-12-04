/**
 * Virtual Silicon V1.0. Persistent, recursive `.self()` memory with a cheaper admission-once check.
 * Arms on the same fresh tasks: flat (V0.8 flat reference), flat + same closed forms (fairness reference),
 * hierarchical V0.9 (frozen engine, imported unchanged), hierarchical V1.0, and three ablations.
 * The preregistration hash is sealed before any arm runs. Software operation counts only.
 * No new architectural level, no physical board, no plant writes, no production RTL.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { seal, sha256Text, stableJson } from "../hash";
import { round12, type Verdict } from "./benchmark-v02";
import { MEMORY_OP_UNIT_COST, PROXY_PRICE_LABEL, SOFTWARE_OP_UNIT_COST } from "./benchmark-v03";
import { edgePayload, foldReceived, FOUR_CELL } from "./cluster-v04";
import { step } from "./cell";
import { addAccounting, aggregateCommitted, blankAccounting, subtractAccounting } from "./accounting-v08";
import { CELL_COUNT, CHILD_COUNT, portWords } from "./cluster-v08";
import { INTER_CLUSTER_BONDS } from "./routing-v08";
import { driveFlatSupercluster } from "./hierarchy-v08";
import { CausalVerifiedMemory, PROBE_VERIFY_OPS, RETRIEVE_OPS, rejectUnverifiedProbe } from "./memory";
import { SCP_STUB_KIND, SCP_STUB_LABEL } from "./skip-recovery";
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
import { Level2SuperclusterV09, assertV09SealRejectsPrivateRead, createV09Children, type Action, type AuditWitness } from "./hierarchy-v09";
import {
  CONDITION_KEY,
  CURRENT_GENERATION,
  SelfMemory,
  assertMemoryLedger,
  assertVertexClosedForm,
  deriveEntry,
  type MemoryCounters,
  type SelfEntry,
} from "./self-memory-v09";
import { AutonomyController, EVIDENCE_COUNT_OPS, evidenceFrom, type DecisionRecord } from "./autonomy-v09";
import { Level2SuperclusterV10, assertV10SealRejectsPrivateRead, createV10Children } from "./hierarchy-v10";
import {
  CHEAP_CHECK_RULE,
  CompositeStore,
  GATE_OPS,
  GENERATION,
  GENERATION_RULE,
  L1_ADMISSION_OPS,
  L1_BODY_LOAD_OPS,
  L1_CAPACITY,
  L1_LOAD_INDEX_OPS,
  L1_LOOKUP_OPS,
  L1_PERSIST_OPS,
  L1_WRITE_OPS,
  L2_ADMISSION_OPS,
  L2_CAPACITY,
  L2_CONDITION_KEY,
  L2_LOAD_INDEX_OPS,
  L2_LOOKUP_OPS,
  L2_PERSIST_OPS,
  L2_WRITE_OPS,
  HANDLE_OPS_PER_CHILD,
  PERSISTENCE_RULE,
  PersistentSelfStore,
  SOUNDNESS_RULE_V10,
  STALE_GENERATION,
  TOUCH_OPS,
  VERSION_LIMIT,
  assertPersistentLedger,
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
import { CLOSED_FACE_OPS, CLOSED_FORM_RULE, CLOSED_VERTEX_OPS, closedFormCell } from "./closed-form-v10";
import {
  EPOCHS_PER_RUN,
  FRESH_SEEDS,
  RUNS,
  TASKS_PER_EPOCH,
  TASKS_PER_RUN,
  WORKLOADS,
  buildVirtualSiliconV10Tasks,
  distinctIdentities,
  type V10Task,
  type WorkloadId,
} from "./suite-v10";
import { FROZEN_FILE_LIST as V09_FROZEN_FILE_LIST } from "./benchmark-v09";
import { V09_FIXTURE_PATH } from "./benchmark-v09";
import { buildVirtualSiliconV09Tasks } from "./suite-v09";

export const V10_FIXTURE_PATH = "fixtures/capability/virtual-silicon-v1.0.json";
export const V10_PREREG_PATH = "fixtures/capability/virtual-silicon-v1.0-prereg.json";
export const V10_REPLAY_COMMAND = "npm run virtual-silicon:v1.0-benchmark";
export const V10_CHECK_COMMAND = "npm run check:virtual-silicon-v1.0";
export const V10_STATUS = "RECORDED — SOFTWARE PERSISTENT RECURSIVE MEMORY TEST";

export const PRIMARY_RULE =
  "PRIMARY: on the pooled aggregate of all four workloads and all three runs, hierarchical V1.0 strictly beats the frozen hierarchical V0.9 arm on BOTH (a) operations per verified outcome, tested as totalOps_v10 * verified_v09 < totalOps_v09 * verified_v10, and (b) proxy cost per verified outcome, tested as proxyNumerator_v10 * verified_v09 < proxyNumerator_v09 * verified_v10, where proxyNumerator = totalOps * 1 + memoryOps * 2. Both are integer cross-multiplications. The verdict also requires: every arm bit-exact on every cell, every Level 1 view, and every Level 2 view; every V0 future probe and every adversarial memory probe rejected and every valid control accepted; every cost counted (channels sum to the total on every level); reuse gated; and the V0.9 arm reproducing the recorded V0.9 fixture on the V0.9 schedule. MET if all hold, NOT MET if a finite test fails, INSUFFICIENT_EVIDENCE if a test is not finite.";
export const PROXY_RULE =
  "Economic proxy: the frozen V0.3 weights, 1 per software operation and 2 per memory operation, labeled proxy, not market price. proxyNumerator = totalOps * 1 + memoryOps * 2, the same formula the V0.9 fixture used. memoryOps are the V0 probe retrieve and verify operations plus every operation on a memory path: lookups, gates, admission chains, body loads, index loads, writes, persistence writes, tombstones, evictions, touches, handle traffic, and probe-harness operations. The classification is conservative: arithmetic inside an admission chain is charged as memory, as V0.9 charged its witness chain.";
export const FAIRNESS_RULE =
  "Fairness finding, stated before the run: the V1.0 admission chain (inherited from V0.9) and the V1.0 face derivation use closed forms of the V0 vertex and face loops. Flat could use the same closed forms for fresh computation. The pre-declared 'flat-closed-form' arm does exactly that, so the report shows whether a V1.0 win is reuse or only the algebraic shortcut. The V1.0 per-reuse gate itself uses no closed form: it is word-for-word comparison. V1.0 fresh computation still runs the frozen V0 step.";
export const FLAT_MEMORY_NOTE =
  "Flat and flat-closed-form have no memory. A hierarchical win over them on a repeat workload is a reuse advantage. On the no-repeat workload reuse cannot help.";
export const CUSTOMER_RULE =
  "Customer framing: a customer saving is stated only for a baseline whose proxy cost per verified outcome is strictly higher than V1.0's on the pooled aggregate. The baseline is named. Otherwise the statement says no saving.";

export const DECISIONS = [
  "V1.0 adds no architectural level. Level 0 is the frozen V0.7 cell. Level 1 and Level 2 keep the V0.8 shape with the V0.9 commit-in-place ledger. V1.0 units are new classes in new files; V0 through V0.9 files are imported and never edited.",
  `Persistent memory: each Level 1 child slot owns ${L1_CAPACITY} fixed record slots and the Level 2 parent owns ${L2_CAPACITY} composite slots, least recently used eviction. Each workload runs R = ${RUNS} pre-declared runs. At the end of a run the stores serialize into an image; the next run reloads it. Persistence and load costs are counted.`,
  `Recursive reuse: a Level 1 record reused or written on a task is proposed upward as a 1-word handle (slot x ${VERSION_LIMIT} + version, ${HANDLE_OPS_PER_CHILD} operations per child). The parent reuses a composite only when all four handles match a composite that is admitted. A composite or a record retained in an earlier run is proposed in a later run through the same gates plus first-use admission.`,
  "Cheaper check: admission once. Self-written records are admitted at write; loaded records pass the full V0.9 witness chain on first proposal. Each later reuse runs only exact identity, condition, generation, and admission-tag gates.",
  "Autonomy: the frozen V0.9 controller (same warm-up, 1/4 threshold, re-probe) runs in every memory arm, fresh at the start of each run, on Level 1 evidence.",
  "Adversarial memory probes run once per memory arm per workload, at the end of run 0 epoch 1, on records planted into a store image: poisoned output, poisoned but internally consistent, poisoned faces, stale generation (the V0.9 generation), wrong generation, mismatched condition, outputs of another input filed under this identity, a write attempt on an admitted record, a poisoned composite view, a composite naming a stale handle, and a composite of wrong generation. All must be rejected. Unmodified record and composite controls must be accepted. The V0.9 arm runs its own V0.9 probe set at the same point.",
  "Workloads: repeat-cycle, hot-cold, no-repeat (new tasks in every run), and cross-run (no repeat within a run; runs 1 and 2 replay run 0). K = 6 epochs of 4 tasks per run. The verdict uses the pooled aggregate; each workload and each run is reported.",
  "Fresh seeds: 35 seeds that are not 9 or 13 and do not appear in any earlier capability fixture, including V0.9. The check script reads every fixture and asserts disjointness.",
  "The V0.9 arm is the frozen V0.9 engine (Level2SuperclusterV09, SelfMemory, AutonomyController) driven by the same task protocol as the V0.9 benchmark. It has no persistence, so each run starts with empty V0.9 memory. The check script replays the V0.9 schedule through this driver and requires the recorded V0.9 totals.",
  "BarrierNode is off. Skip-and-recovery is off. Edge nodes are off. The 4D-SCP STUB keeps its label and is not called; face-sum arithmetic is recomputed in software.",
  "V1.1 Hardware correspondence stays PROPOSED.",
] as const;

const FROZEN_FILES = [
  ...V09_FROZEN_FILE_LIST,
  "fixtures/capability/virtual-silicon-v0.9.json",
  "fixtures/capability/virtual-silicon-v0.9-prereg.json",
  "src/lib/capability/engine/virtual-silicon/autonomy-v09.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v09.ts",
  "src/lib/capability/engine/virtual-silicon/hierarchy-v09.ts",
  "src/lib/capability/engine/virtual-silicon/self-memory-v09.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v09.ts",
] as const;

export const FROZEN_FILE_LIST: readonly string[] = FROZEN_FILES;

let preregSealed = false;

function assertSealed(): void {
  if (!preregSealed) throw new Error("an arm ran before the preregistration was sealed");
}

function repoRoot(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  return join(here, "..", "..", "..", "..", "..");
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

type V09State = {
  run: number;
  memories: SelfMemory[];
  controller: AutonomyController | null;
  epochStart: MemoryCounters[];
  probeReport: ProbeReport | null;
  decisions: (DecisionRecord & { readonly run: number })[];
  finished: MemoryCounters[];
};

function v09Snapshot(memories: readonly SelfMemory[]): MemoryCounters[] {
  return memories.map((memory) => ({ ...memory.counters }));
}

function v09Delta(before: readonly MemoryCounters[], after: readonly MemoryCounters[]): MemoryCounters {
  const out = { ...before[0]! };
  for (const key of Object.keys(out) as (keyof MemoryCounters)[]) {
    let value = 0;
    for (let index = 0; index < after.length; index += 1) value += after[index]![key] - before[index]![key];
    out[key] = value;
  }
  return out;
}

function newV09State(): V09State {
  return { run: -1, memories: [], controller: null, epochStart: [], probeReport: null, decisions: [], finished: [] };
}

/** Same five adversarial cases and one control as the V0.9 benchmark, on the frozen V0.9 SelfMemory. */
function runV09MemoryProbes(memory: SelfMemory): ProbeReport {
  const base = memory.newestEntry();
  if (!base) throw new Error("no record exists for the memory probes");
  const inbound = base.identity;
  const forgedStates = base.cells.map((cell, index) => (index === 0
    ? [((cell.state[0] + 1) & 65535), cell.state[1], cell.state[2], cell.state[3]] as const
    : cell.state));
  const variants: { id: string; expect: ProbeCase["expect"]; entry: SelfEntry }[] = [
    { id: "poisoned-output", expect: "rejected", entry: { ...base, view: { ...base.view, outcome: (base.view.outcome + 1) & 65535 } } },
    { id: "poisoned-consistent", expect: "rejected", entry: deriveEntry(base.identity, forgedStates) },
    { id: "stale-generation", expect: "rejected", entry: { ...base, generation: CURRENT_GENERATION - 1 } },
    { id: "mismatched-condition", expect: "rejected", entry: { ...base, condition: [CONDITION_KEY[0], CONDITION_KEY[1] + 1, CONDITION_KEY[2], CONDITION_KEY[3]] } },
    { id: "mismatched-identity", expect: "rejected", entry: { ...base, identity: [(base.identity[0]! % 250) + 1, ...base.identity.slice(1)] } },
    { id: "valid-control", expect: "accepted", entry: base },
  ];
  const cases: ProbeCase[] = [];
  let ops = 0;
  for (const variant of variants) {
    const scratch = new SelfMemory();
    scratch.plantForProbe(inbound, variant.entry);
    const found = scratch.lookup(inbound);
    const caseOps = scratch.counters.lookupOps + scratch.counters.verifyOps + scratch.counters.touchOps;
    ops += caseOps;
    const result: ProbeCase["result"] = found.kind === "hit" ? "accepted" : found.kind === "rejected" ? "rejected" : "miss";
    const reasons = found.kind === "rejected" ? found.reasons : [];
    cases.push({ id: variant.id, scale: "level1", expect: variant.expect, result, reasons, ops: caseOps, passed: result === variant.expect });
  }
  const adversarial = cases.filter((item) => item.expect === "rejected");
  return { cases, ops, rejected: adversarial.filter((item) => item.result === "rejected").length, adversarial: adversarial.length };
}

function runV09Arm(task: TaskLike, reference: Reference, state: V09State, epochsPerRun: number, tasksPerEpoch: number, lastTaskOfRun: boolean): TaskOutcome {
  const run = task.run ?? 0;
  if (run !== state.run) {
    if (state.memories.length > 0) state.finished.push(...v09Snapshot(state.memories));
    state.run = run;
    state.memories = Array.from({ length: CHILD_COUNT }, () => new SelfMemory());
    state.controller = new AutonomyController();
    state.epochStart = v09Snapshot(state.memories);
  }
  const messages = messagesFor(task);
  const cells = freshCells();
  const controller = state.controller!;
  const action: Action = controller.action();
  const children = createV09Children(cells, { commitInPlace: true }, state.memories, "COMPUTE_ONLY");
  const parent = new Level2SuperclusterV09(children, { commitInPlace: true }, action);
  const before = v09Snapshot(state.memories);
  parent.load(messages);
  parent.step();
  const view = parent.commit();
  const delta = v09Delta(before, v09Snapshot(state.memories));
  const probes = rejectProbes(task.cells);
  const witnesses = children.flatMap((child) => [...child.auditWitnesses()]);
  const checked = audit(witnesses, children.map((child) => child.commit()), view, reference);
  const cellCost = children.reduce((sum, child) => addAccounting(sum, child.cellAccounting()), blankAccounting());
  const clusterCost = children.reduce((sum, child) => addAccounting(sum, child.accounting()), blankAccounting());
  const hits = children.filter((child) => child.path() === "hit").length;
  if (action === "COMPUTE_ONLY" && (hits !== 0 || delta.lookups !== 0 || delta.writes !== 0)) throw new Error("COMPUTE_ONLY performed a lookup or a write");
  if (delta.verifiedHits !== hits) throw new Error("hit count disagrees with the memory counters");
  let level1Extra: Extra = {
    memLookupOps: delta.lookupOps,
    memVerifyOps: delta.verifyOps,
    memWriteOps: delta.writeOps,
    memEvictOps: delta.evictOps,
    memTouchOps: delta.touchOps,
  };
  let level2Extra: Extra = {
    controlOps: parent.controlOps(),
    controlMessages: parent.controlOps() / 2,
    evidenceCountOps: (delta.lookups + delta.verifiedHits) * EVIDENCE_COUNT_OPS,
  };
  const endOfEpoch = task.slot === tasksPerEpoch - 1;
  if (endOfEpoch && task.epoch < epochsPerRun - 1) {
    const now = v09Snapshot(state.memories);
    const decisionOps = controller.decide(task.epoch, evidenceFrom(state.epochStart, now));
    state.decisions.push({ ...controller.log[controller.log.length - 1]!, run });
    state.epochStart = now;
    level2Extra = { ...level2Extra, evidenceReadOps: 16, evidenceReads: 8, decisionOps: decisionOps - 16 };
  } else if (endOfEpoch) {
    state.epochStart = v09Snapshot(state.memories);
  }
  if (endOfEpoch && task.epoch === 1 && run === 0) {
    const report = runV09MemoryProbes(state.memories[0]!);
    state.probeReport = report;
    level1Extra = { ...level1Extra, probeHarnessOps: report.ops };
  }
  if (lastTaskOfRun) {
    state.finished.push(...v09Snapshot(state.memories));
    state.memories = [];
    state.run = -2;
  }
  const levels: Levels = {
    0: ledger(addAccounting(cellCost, { ...blankAccounting(), probeOps: probes.ops, verifyOps: checked.l0 })),
    1: ledger(addAccounting(subtractAccounting(clusterCost, cellCost), { ...blankAccounting(), verifyOps: checked.l1 }), level1Extra),
    2: ledger(addAccounting(parent.ownAccounting(), { ...blankAccounting(), verifyOps: checked.l2 }), level2Extra),
  };
  const verified = checked.exact === CELL_COUNT && checked.faces === 0 && checked.clustersMatch && checked.level2Match && probes.rejected === CELL_COUNT;
  return { levels, verified, exact: checked.exact, faces: checked.faces, v0Probes: probes.rejected, hits, l2Hits: 0, childTasks: CHILD_COUNT };
}

// ---------------------------------------------------------------------------
// V1.0 arms

export type V10Config = {
  readonly cheapVerify: boolean;
  readonly persist: boolean;
  readonly recursion: boolean;
};

export const V10_CONFIGS = {
  "hierarchical-v1.0": { cheapVerify: true, persist: true, recursion: true },
  "cheap-verify-only": { cheapVerify: true, persist: false, recursion: false },
  "persistence-only": { cheapVerify: false, persist: true, recursion: false },
  "no-recursion": { cheapVerify: true, persist: true, recursion: false },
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
  const parent = new Level2SuperclusterV10(children, { commitInPlace: true }, action, state.composite);
  parent.load(messages);
  parent.step();
  const view = parent.commit();
  const probes = rejectProbes(task.cells);
  const witnesses = children.flatMap((child) => [...child.auditWitnesses()]);
  const checked = audit(witnesses, children.map((child) => child.commit()), view, reference);
  const cellCost = children.reduce((sum, child) => addAccounting(sum, child.cellAccounting()), blankAccounting());
  const clusterCost = children.reduce((sum, child) => addAccounting(sum, child.accounting()), blankAccounting());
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
// Totals

type ArmId = "flat" | "flat-closed-form" | "hierarchical-v0.9" | V10ArmId;
export const PRIMARY_ARMS = ["flat", "hierarchical-v0.9", "hierarchical-v1.0"] as const;
export const FAIRNESS_ARM = "flat-closed-form" as const;
export const ABLATION_ARMS = ["cheap-verify-only", "persistence-only", "no-recursion"] as const;
export const ALL_ARMS: readonly ArmId[] = ["flat", "flat-closed-form", "hierarchical-v0.9", "hierarchical-v1.0", "cheap-verify-only", "persistence-only", "no-recursion"];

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
} | { readonly v09: MemoryCounters };

function armRecord(id: ArmId, total: ArmTotals, memory: MemoryStats | null, probes: ProbeReport | null, decisions: readonly (DecisionRecord & { run: number })[], epochsPerRun: number) {
  const summed = sumLevels(total.levels);
  const totalOps = totalOf(summed);
  const levels = ([0, 1, 2] as const).map((level) => ({ ...ledgerRecord(total.levels[level]), level }) as Record<string, number> & { level: number; totalOps: number; interLevelOps: number });
  const channelsOk = levels.every((level) => channelsSum(level) === level.totalOps) && levels.reduce((sum, level) => sum + level.totalOps, 0) === totalOps;
  if (summed.base.scpStubOps !== 0) throw new Error("the 4D-SCP stub was called");
  let memoryRecord: Record<string, unknown> | null = null;
  if (memory && "v09" in memory) {
    const m = memory.v09;
    memoryRecord = {
      kind: "v0.9",
      eligibleLookups: m.lookups,
      verifiedHits: m.verifiedHits,
      liveRejections: m.rejections,
      writes: m.writes,
      evictions: m.evictions,
      reuseRate: m.lookups > 0 ? round12(m.verifiedHits / m.lookups) : null,
      reuseRateFraction: `${m.verifiedHits}/${m.lookups}`,
      crossRunHits: 0,
    };
  } else if (memory) {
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

type ArmRecord = ReturnType<typeof armRecord>;

function measureTasks(tasks: readonly TaskLike[], arms: readonly ArmId[], runs: number, epochsPerRun: number, tasksPerEpoch: number) {
  assertSealed();
  const totals = Object.fromEntries(arms.map((arm) => [arm, blankTotals(runs, epochsPerRun)])) as Record<ArmId, ArmTotals>;
  const v09 = newV09State();
  const v10 = Object.fromEntries((Object.keys(V10_CONFIGS) as V10ArmId[]).map((arm) => [arm, newV10State(V10_CONFIGS[arm])])) as Record<V10ArmId, V10State>;
  tasks.forEach((task, index) => {
    const lastTaskOfRun = index === tasks.length - 1 || (tasks[index + 1]!.run ?? 0) !== (task.run ?? 0);
    const flat = runFlat(task);
    if (arms.includes("flat")) accumulate(totals.flat, task, flat.outcome, epochsPerRun);
    if (arms.includes("flat-closed-form")) accumulate(totals["flat-closed-form"], task, runFlatClosedForm(task, flat), epochsPerRun);
    if (arms.includes("hierarchical-v0.9")) accumulate(totals["hierarchical-v0.9"], task, runV09Arm(task, flat.reference, v09, epochsPerRun, tasksPerEpoch, lastTaskOfRun), epochsPerRun);
    for (const arm of Object.keys(V10_CONFIGS) as V10ArmId[]) {
      if (arms.includes(arm)) accumulate(totals[arm], task, runV10Arm(task, flat.reference, v10[arm], epochsPerRun, tasksPerEpoch, lastTaskOfRun), epochsPerRun);
    }
  });
  return arms.map((arm) => {
    if (arm === "hierarchical-v0.9") {
      const finished = v09.finished;
      const blank = { ...new SelfMemory().counters };
      return armRecord(arm, totals[arm], { v09: v09Delta(finished.map(() => blank), finished) }, v09.probeReport, v09.decisions, epochsPerRun);
    }
    if (arm in V10_CONFIGS) {
      const state = v10[arm as V10ArmId];
      return armRecord(arm, totals[arm], { l1: state.l1Total, l2: state.config.recursion ? state.l2Total : null, runs: state.runs }, state.probeReport, state.decisions, epochsPerRun);
    }
    return armRecord(arm, totals[arm], null, null, [], epochsPerRun);
  });
}

/**
 * V0.9 parity replay: the recorded V0.9 schedule through this file's flat and frozen-V0.9 drivers.
 * The check script compares the result with the V0.9 fixture's recorded flat and hierarchical-v0.9 totals.
 */
export function replayV09Schedule(schedule: Readonly<Record<string, readonly TaskLike[]>>) {
  const previous = preregSealed;
  preregSealed = true;
  try {
    return Object.entries(schedule).map(([id, tasks]) => {
      const arms = measureTasks(tasks, ["flat", "hierarchical-v0.9"], 1, 6, 4);
      return {
        id,
        flat: { totalOps: arms[0]!.totalOps, numerator: arms[0]!.proxy.numerator, verified: arms[0]!.verifiedOutcomes },
        v09: { totalOps: arms[1]!.totalOps, numerator: arms[1]!.proxy.numerator, verified: arms[1]!.verifiedOutcomes, memoryProbesRejected: arms[1]!.memoryProbesRejected },
      };
    });
  } finally {
    preregSealed = previous;
  }
}

function workloadRecord(id: WorkloadId, tasks: readonly V10Task[]) {
  const arms = measureTasks(tasks, ALL_ARMS, RUNS, EPOCHS_PER_RUN, TASKS_PER_EPOCH);
  const workload = WORKLOADS.find((item) => item.id === id)!;
  return {
    id,
    kind: workload.kind,
    profile: workload.profile,
    runs: RUNS,
    epochsPerRun: EPOCHS_PER_RUN,
    tasksPerEpoch: TASKS_PER_EPOCH,
    tasks: tasks.length,
    distinctTasks: distinctIdentities(tasks),
    seeds: [...workload.hotSeeds, ...workload.coldSeeds],
    arms,
  };
}

type WorkloadRecord = ReturnType<typeof workloadRecord>;

function armOf(workload: WorkloadRecord, id: ArmId): ArmRecord {
  const found = workload.arms.find((arm) => arm.id === id);
  if (!found) throw new Error(`missing arm ${id}`);
  return found;
}

function strictlyBetter(aOps: number, aVer: number, bOps: number, bVer: number): { passed: boolean; test: string; finite: boolean } {
  const left = aOps * bVer;
  const right = bOps * aVer;
  const finite = aVer > 0 && bVer > 0 && Number.isSafeInteger(left) && Number.isSafeInteger(right);
  return { passed: finite && left < right, test: `${left} < ${right}`, finite };
}

function pooled(workloads: readonly WorkloadRecord[], id: ArmId) {
  const arms = workloads.map((workload) => armOf(workload, id));
  const sum = (pick: (arm: ArmRecord) => number) => arms.reduce((total, arm) => total + pick(arm), 0);
  const totalOps = sum((arm) => arm.totalOps);
  const verified = sum((arm) => arm.verifiedOutcomes);
  const tasks = sum((arm) => arm.tasks);
  const memoryOps = sum((arm) => arm.proxy.memoryOps);
  const levels = [0, 1, 2].map((level) => ({
    level,
    totalOps: sum((arm) => arm.levels[level]!.totalOps!),
    interLevelOps: sum((arm) => arm.levels[level]!.interLevelOps!),
  }));
  const mem = (arm: ArmRecord, key: string): number => (arm.memory ? Number((arm.memory as Record<string, unknown>)[key] ?? 0) : 0);
  const comp = (arm: ArmRecord, key: string): number => {
    const composite = arm.memory ? (arm.memory as { composite?: Record<string, unknown> | null }).composite : null;
    return composite ? Number(composite[key] ?? 0) : 0;
  };
  const hasMemory = arms.some((arm) => arm.memory !== null);
  const runs = Array.from({ length: RUNS }, (_, run) => {
    const ops = sum((arm) => arm.runs[run]?.ops ?? 0);
    const memoryRun = sum((arm) => arm.runs[run]?.memoryOps ?? 0);
    const ver = sum((arm) => arm.runs[run]?.verifiedOutcomes ?? 0);
    return { run, ops, verifiedOutcomes: ver, opsPerVerifiedOutcome: per(ops, ver), proxyCostPerVerifiedOutcome: proxyRecord(ops, memoryRun, ver).estimatedCostPerVerifiedOutcome };
  });
  return {
    id,
    totalOps,
    verifiedOutcomes: verified,
    tasks,
    opsPerVerifiedOutcome: per(totalOps, verified),
    interLevelOps: sum((arm) => arm.interLevelOps),
    interLevelMessages: sum((arm) => arm.interLevelMessages),
    levels,
    bitExact: arms.every((arm) => arm.bitExactMatches === arm.cells && arm.faceMismatches === 0),
    allVerified: verified === tasks,
    v0ProbesRejected: arms.every((arm) => arm.v0ProbesRejected === arm.cells),
    memoryProbesRejected: sum((arm) => arm.memoryProbesRejected),
    memoryProbesAdversarial: sum((arm) => arm.memoryProbesAdversarial),
    controlProbePassed: arms.every((arm) => arm.memoryProbeCases.every((item) => item.passed)),
    channelsSumToTotal: arms.every((arm) => arm.channelsSumToTotal),
    childComputationsAvoided: sum((arm) => arm.childComputationsAvoided),
    compositeReuses: sum((arm) => arm.compositeReuses),
    reuse: hasMemory
      ? {
        eligibleLookups: sum((arm) => mem(arm, "eligibleLookups")),
        verifiedHits: sum((arm) => mem(arm, "verifiedHits")),
        crossRunHits: sum((arm) => mem(arm, "crossRunHits")),
        liveRejections: sum((arm) => mem(arm, "liveRejections")),
        admissions: sum((arm) => mem(arm, "admissions")),
        writes: sum((arm) => mem(arm, "writes")),
        evictions: sum((arm) => mem(arm, "evictions")),
        invalidatedAtLoad: sum((arm) => mem(arm, "invalidatedAtLoad")),
        persistedRecords: sum((arm) => mem(arm, "persistedRecords")),
        loadedRecords: sum((arm) => mem(arm, "loadedRecords")),
        tombstones: sum((arm) => mem(arm, "tombstones")),
        rate: sum((arm) => mem(arm, "eligibleLookups")) > 0 ? round12(sum((arm) => mem(arm, "verifiedHits")) / sum((arm) => mem(arm, "eligibleLookups"))) : null,
        fraction: `${sum((arm) => mem(arm, "verifiedHits"))}/${sum((arm) => mem(arm, "eligibleLookups"))}`,
        composite: {
          proposals: sum((arm) => comp(arm, "proposals")),
          verifiedHits: sum((arm) => comp(arm, "verifiedHits")),
          crossRunHits: sum((arm) => comp(arm, "crossRunHits")),
          rejections: sum((arm) => comp(arm, "rejections")),
          admissions: sum((arm) => comp(arm, "admissions")),
          writes: sum((arm) => comp(arm, "writes")),
          invalidatedAtLoad: sum((arm) => comp(arm, "invalidatedAtLoad")),
          persistedRecords: sum((arm) => comp(arm, "persistedRecords")),
        },
      }
      : null,
    runs,
    proxy: proxyRecord(totalOps, memoryOps, verified),
  };
}

/** Measure a whole schedule. Requires the sealed preregistration. */
export function measureWorkloadSet(schedule: Readonly<Record<WorkloadId, readonly V10Task[]>>) {
  assertSealed();
  return WORKLOADS.map((workload) => workloadRecord(workload.id, schedule[workload.id]));
}

// ---------------------------------------------------------------------------
// Preregistration

function frozenHashes(): { readonly path: string; readonly sha256: string }[] {
  const root = repoRoot();
  if (!readFileSync(join(root, "package.json"), "utf8").includes("check:virtual-silicon-v0.9")) throw new Error("repo root resolution drifted");
  return FROZEN_FILES.map((path) => ({ path, sha256: sha256Text(readFileSync(join(root, path), "utf8")) }));
}

function scheduleRecord(schedule: Readonly<Record<WorkloadId, readonly V10Task[]>>) {
  return WORKLOADS.flatMap((workload) => schedule[workload.id].map((task) => ({
    workload: task.workload,
    taskId: task.taskId,
    run: task.run,
    epoch: task.epoch,
    slot: task.slot,
    role: task.role,
    seed: task.seed,
    unique: task.unique,
    signature_sha256: sha256Text(task.signature),
  })));
}

export function preregistrationBody(schedule = buildVirtualSiliconV10Tasks()) {
  const full = WORKLOADS.flatMap((workload) => schedule[workload.id].map((task) => ({
    taskId: task.taskId,
    cells: task.cells.map((cell) => ({ index: cell.index, features: [...cell.features], futureProbe: [...cell.futureProbe] })),
  })));
  return {
    format: "virtual-silicon-v1.0-preregistration",
    milestone: "V1.0",
    title: "Virtual Silicon V1.0 — Persistent recursive verified memory",
    status: "PRE-REGISTERED BEFORE ANY ARM RAN",
    software_simulation_only: true,
    physical_asic: false,
    physical_fpga: false,
    rtl_generated: false,
    level4_writes: false,
    phi: false,
    clinical_claims: false,
    new_architectural_levels: 0,
    power: "needs real board",
    acquisition_gate: "LOCKED, 0 of 5",
    scp_stub: { label: SCP_STUB_LABEL, kind: SCP_STUB_KIND, called: false, wired_to_production: false },
    framing: "Software operation counts on a simulated supercluster. Not a device speedup, not a time measurement, not a market price.",
    arms: [
      { id: "flat", role: "primary reference", description: "The V0.8 flat 16-cell reference driver. No memory." },
      { id: "flat-closed-form", role: "fairness reference", description: CLOSED_FORM_RULE },
      { id: "hierarchical-v0.9", role: "primary baseline (frozen)", description: "The V0.9 hierarchical engine imported unchanged: commit in place, capacity-8 SelfMemory per child with the 431-operation chain on every reuse, the V0.9 controller. No persistence: memory and controller start empty in each run." },
      { id: "hierarchical-v1.0", role: "primary candidate", description: "Commit in place, persistent Level 1 stores, persistent Level 2 composites, admission-once check, the V0.9 controller." },
      { id: "cheap-verify-only", role: "ablation", description: "Admission-once check without persistence and without composites: stores start empty in each run." },
      { id: "persistence-only", role: "ablation", description: "Persistence without the cheaper check and without composites: every reuse runs the full chain." },
      { id: "no-recursion", role: "ablation", description: "Persistence and the cheaper check without Level 2 composites." },
    ],
    primary_rule: PRIMARY_RULE,
    proxy_rule: PROXY_RULE,
    fairness_rule: FAIRNESS_RULE,
    customer_rule: CUSTOMER_RULE,
    flat_memory_note: FLAT_MEMORY_NOTE,
    memory: {
      persistence_rule: PERSISTENCE_RULE,
      generation_rule: GENERATION_RULE,
      cheap_check_rule: CHEAP_CHECK_RULE,
      soundness_proof: SOUNDNESS_RULE_V10,
      generation: GENERATION,
      stale_generation: STALE_GENERATION,
      condition_key: [...CONDITION_KEY],
      composite_condition_key: [...L2_CONDITION_KEY],
      level1_capacity_per_child: L1_CAPACITY,
      level2_capacity: L2_CAPACITY,
      version_limit: VERSION_LIMIT,
      ledger: {
        l1_lookup: L1_LOOKUP_OPS,
        gate: GATE_OPS,
        touch: TOUCH_OPS,
        l1_write: L1_WRITE_OPS,
        l1_persist: L1_PERSIST_OPS,
        l1_load_index: L1_LOAD_INDEX_OPS,
        l1_body_load: L1_BODY_LOAD_OPS,
        l1_admission: L1_ADMISSION_OPS,
        handle_per_child: HANDLE_OPS_PER_CHILD,
        l2_lookup: L2_LOOKUP_OPS,
        l2_write: L2_WRITE_OPS,
        l2_persist: L2_PERSIST_OPS,
        l2_load_index: L2_LOAD_INDEX_OPS,
        l2_admission: L2_ADMISSION_OPS,
        closed_vertex_per_cell: CLOSED_VERTEX_OPS,
        closed_face_per_cell: CLOSED_FACE_OPS,
      },
    },
    runs: RUNS,
    epochs_per_run: EPOCHS_PER_RUN,
    tasks_per_epoch: TASKS_PER_EPOCH,
    tasks_per_run: TASKS_PER_RUN,
    workload_grid: WORKLOADS.map((workload) => ({ id: workload.id, kind: workload.kind, profile: workload.profile, hotPerEpoch: workload.hotPerEpoch, coldPerEpoch: workload.coldPerEpoch, coldAcrossRuns: workload.coldAcrossRuns, factor: workload.factor })),
    fresh_seeds: [...FRESH_SEEDS],
    reserved_seed_rule: "Seeds 9 and 13 and every seed recorded in any earlier capability fixture are excluded. The check script reads every fixture and asserts disjointness.",
    economic_proxy: { label: PROXY_PRICE_LABEL, software: SOFTWARE_OP_UNIT_COST, memory: MEMORY_OP_UNIT_COST },
    decisions: [...DECISIONS],
    results_forbidden_in_this_file: true,
    schedule: scheduleRecord(schedule),
    schedule_sha256: sha256Text(stableJson(full)),
    replay: { command: V10_REPLAY_COMMAND, check: V10_CHECK_COMMAND },
  };
}

export function sealVirtualSiliconV10Preregistration(): { readonly text: string; readonly hash: string; readonly fileSha256: string } {
  const source = preregistrationBody();
  const prereg = seal(source, "preregistrationHash");
  if (sha256Text(stableJson(source)) !== prereg.hash) throw new Error("preregistration hash drifted before the run");
  if (prereg.text.includes("\"totalOps\"") || prereg.text.includes("\"verdict\"") || prereg.text.includes("\"opsPerVerifiedOutcome\"")) {
    throw new Error("preregistration contains a measured result field");
  }
  preregSealed = true;
  return { text: prereg.text, hash: prereg.hash, fileSha256: sha256Text(prereg.text) };
}

function assertContracts() {
  assertMemoryLedger();
  assertPersistentLedger();
  const closed = assertVertexClosedForm();
  const v09Isolation = assertV09SealRejectsPrivateRead();
  const v10Isolation = assertV10SealRejectsPrivateRead();
  return { closedFormCases: closed.cases, v09IsolationAttempts: v09Isolation.attempts, v10IsolationAttempts: v10Isolation.attempts };
}

function measure() {
  assertSealed();
  const contracts = assertContracts();
  const schedule = buildVirtualSiliconV10Tasks();
  return { contracts, workloads: measureWorkloadSet(schedule), frozen: frozenHashes() };
}

function verdictFor(passed: boolean, finite: boolean): Verdict {
  if (!finite) return "INSUFFICIENT_EVIDENCE";
  return passed ? "MET" : "NOT MET";
}

function pct(numerator: number | null, denominator: number | null): number | null {
  return numerator !== null && denominator !== null && denominator !== 0 ? round12((denominator - numerator) / denominator) : null;
}

export function buildVirtualSiliconV10Fixture(v09Parity: { readonly matches: boolean; readonly detail: string }) {
  const prereg = sealVirtualSiliconV10Preregistration();
  const first = measure();
  const second = measure();
  const repeatHash = sha256Text(stableJson(first));
  const repeatMatch = repeatHash === sha256Text(stableJson(second));
  const workloads = first.workloads;
  const aggregate = Object.fromEntries(ALL_ARMS.map((arm) => [arm, pooled(workloads, arm)])) as Record<ArmId, ReturnType<typeof pooled>>;
  const flat = aggregate.flat;
  const fair = aggregate["flat-closed-form"];
  const v09 = aggregate["hierarchical-v0.9"];
  const v10 = aggregate["hierarchical-v1.0"];
  const opsTest = strictlyBetter(v10.totalOps, v10.verifiedOutcomes, v09.totalOps, v09.verifiedOutcomes);
  const proxyTest = strictlyBetter(v10.proxy.numerator, v10.verifiedOutcomes, v09.proxy.numerator, v09.verifiedOutcomes);
  const all = Object.values(aggregate);
  const bitExact = all.every((arm) => arm.bitExact && arm.allVerified);
  const probesRejected = all.every((arm) => arm.v0ProbesRejected && arm.memoryProbesRejected === arm.memoryProbesAdversarial && arm.controlProbePassed);
  const accounted = all.every((arm) => arm.channelsSumToTotal);
  const memoryArms = ["hierarchical-v0.9", ...Object.keys(V10_CONFIGS)] as ArmId[];
  const probesPresent = memoryArms.every((arm) => aggregate[arm].memoryProbesAdversarial > 0);
  const reuseGated = memoryArms.every((arm) => aggregate[arm].reuse !== null);
  const passed = opsTest.passed && proxyTest.passed && bitExact && probesRejected && probesPresent && accounted && reuseGated && v09Parity.matches && repeatMatch;
  const verdict = verdictFor(passed, opsTest.finite && proxyTest.finite);
  const versus = (candidate: ReturnType<typeof pooled>, baseline: ReturnType<typeof pooled>) => ({
    ops: strictlyBetter(candidate.totalOps, candidate.verifiedOutcomes, baseline.totalOps, baseline.verifiedOutcomes),
    proxy: strictlyBetter(candidate.proxy.numerator, candidate.verifiedOutcomes, baseline.proxy.numerator, baseline.verifiedOutcomes),
    opsReductionFraction: pct(candidate.opsPerVerifiedOutcome, baseline.opsPerVerifiedOutcome),
    proxyReductionFraction: pct(candidate.proxy.estimatedCostPerVerifiedOutcome, baseline.proxy.estimatedCostPerVerifiedOutcome),
  });
  const vsV09 = versus(v10, v09);
  const vsFlat = versus(v10, flat);
  const vsFair = versus(v10, fair);
  const perWorkload = workloads.map((workload) => {
    const pick = (arm: ArmId) => armOf(workload, arm);
    const row = (arm: ArmId) => ({ ops: pick(arm).opsPerVerifiedOutcome, proxy: pick(arm).proxy.estimatedCostPerVerifiedOutcome });
    const a = pick("hierarchical-v1.0");
    const b = pick("hierarchical-v0.9");
    const f = pick("flat");
    const c = pick("flat-closed-form");
    return {
      id: workload.id,
      kind: workload.kind,
      arms: Object.fromEntries(ALL_ARMS.map((arm) => [arm, row(arm)])),
      v10BeatsV09Ops: strictlyBetter(a.totalOps, a.verifiedOutcomes, b.totalOps, b.verifiedOutcomes),
      v10BeatsV09Proxy: strictlyBetter(a.proxy.numerator, a.verifiedOutcomes, b.proxy.numerator, b.verifiedOutcomes),
      v10BeatsFlatOps: strictlyBetter(a.totalOps, a.verifiedOutcomes, f.totalOps, f.verifiedOutcomes),
      v10BeatsFlatProxy: strictlyBetter(a.proxy.numerator, a.verifiedOutcomes, f.proxy.numerator, f.verifiedOutcomes),
      v10BeatsFairnessOps: strictlyBetter(a.totalOps, a.verifiedOutcomes, c.totalOps, c.verifiedOutcomes),
      v10BeatsFairnessProxy: strictlyBetter(a.proxy.numerator, a.verifiedOutcomes, c.proxy.numerator, c.verifiedOutcomes),
      runs: ALL_ARMS.map((arm) => ({ arm, runs: pick(arm).runs.map((item) => ({ run: item.run, opsPerVerifiedOutcome: item.opsPerVerifiedOutcome, proxyCostPerVerifiedOutcome: item.proxyCostPerVerifiedOutcome, childHits: item.childHits, compositeHits: item.compositeHits })) })),
      reuse: a.memory,
    };
  });
  const ablation = ABLATION_ARMS.map((arm) => ({
    id: arm,
    totalOps: aggregate[arm].totalOps,
    opsPerVerifiedOutcome: aggregate[arm].opsPerVerifiedOutcome,
    proxyCostPerVerifiedOutcome: aggregate[arm].proxy.estimatedCostPerVerifiedOutcome,
    beatsV09Ops: strictlyBetter(aggregate[arm].totalOps, aggregate[arm].verifiedOutcomes, v09.totalOps, v09.verifiedOutcomes).passed,
    beatsV09Proxy: strictlyBetter(aggregate[arm].proxy.numerator, aggregate[arm].verifiedOutcomes, v09.proxy.numerator, v09.verifiedOutcomes).passed,
  }));
  const baselines = [
    { id: "flat", label: "flat 16-cell reference", proxy: flat.proxy.estimatedCostPerVerifiedOutcome, test: vsFlat.proxy },
    { id: "flat-closed-form", label: "flat + same closed forms", proxy: fair.proxy.estimatedCostPerVerifiedOutcome, test: vsFair.proxy },
    { id: "hierarchical-v0.9", label: "hierarchical V0.9", proxy: v09.proxy.estimatedCostPerVerifiedOutcome, test: vsV09.proxy },
  ];
  const savingBaselines = baselines.filter((item) => item.test.passed);
  const noSaving = baselines.filter((item) => !item.test.passed);
  const customer = [
    savingBaselines.length > 0
      ? `On the pooled workload mix, the proxy cost per verified outcome of V1.0 is lower than: ${savingBaselines.map((item) => `${item.label} (${item.test.test})`).join("; ")}. That is the only baseline set against which a proxy saving is stated.`
      : "On the pooled workload mix, V1.0 shows no proxy saving against any baseline.",
    noSaving.length > 0 ? `No saving is stated against: ${noSaving.map((item) => `${item.label} (${item.test.test} is false)`).join("; ")}.` : "",
    "Proxy, not market price. No revenue and no live customer billing are claimed.",
  ].filter(Boolean).join(" ");
  const body = {
    format: "virtual-silicon-v1.0",
    milestone: "V1.0",
    title: "Virtual Silicon V1.0 — Persistent recursive verified memory",
    status: V10_STATUS,
    software_simulation_only: true,
    physical_asic: false,
    physical_fpga: false,
    physical_chip_claim: false,
    rtl_generated: false,
    level4_writes: false,
    phi: false,
    clinical_claims: false,
    new_architectural_levels: 0,
    power: "needs real board",
    acquisition_gate: { line: "LOCKED, 0 of 5", met: 0, of: 5 },
    scp_stub: { label: SCP_STUB_LABEL, kind: SCP_STUB_KIND, called: false, ops: 0, is_rtl_hardware: false, wired_to_production: false },
    framing: "Software operation counts on a simulated supercluster. Not a device speedup, not a time measurement, not a market price.",
    preregistrationHash: prereg.hash,
    preregistration_file_sha256: prereg.fileSha256,
    fresh_seeds: [...FRESH_SEEDS],
    configuration: { runs: RUNS, epochs_per_run: EPOCHS_PER_RUN, tasks_per_epoch: TASKS_PER_EPOCH, workloads: WORKLOADS.map((workload) => workload.id) },
    rules: { primary: PRIMARY_RULE, proxy: PROXY_RULE, fairness: FAIRNESS_RULE, customer: CUSTOMER_RULE, persistence: PERSISTENCE_RULE, generation: GENERATION_RULE, cheap_check: CHEAP_CHECK_RULE, soundness: SOUNDNESS_RULE_V10, closed_form: CLOSED_FORM_RULE },
    decisions: [...DECISIONS],
    contracts: first.contracts,
    repeatability: { runs: 2, match: repeatMatch, hash: repeatHash },
    v09_parity: v09Parity,
    primary: {
      ops_test: opsTest.test,
      ops_passed: opsTest.passed,
      proxy_test: proxyTest.test,
      proxy_passed: proxyTest.passed,
      bit_exact: bitExact,
      probes_rejected: probesRejected && probesPresent,
      accounted,
      reuse_gated: reuseGated,
      v09_parity: v09Parity.matches,
    },
    aggregate,
    secondary: {
      v10_vs_v09: vsV09,
      v10_vs_flat: vsFlat,
      v10_vs_flat_closed_form: vsFair,
      fairness_finding: {
        statement: FAIRNESS_RULE,
        flat_could_use_same_formulas: true,
        v10_beats_flat_closed_form_ops: vsFair.ops.passed,
        v10_beats_flat_closed_form_proxy: vsFair.proxy.passed,
      },
      ablation,
      per_workload: perWorkload,
      flat_memory_note: FLAT_MEMORY_NOTE,
    },
    commercialization: {
      label: PROXY_PRICE_LABEL,
      basis: "Measured counted software operations on this simulated workload mix, weighted with the frozen V0.3 proxy weights. Not a market price, not revenue, not a device speedup, and not a time measurement.",
      flat_cost_per_verified_outcome: flat.proxy.estimatedCostPerVerifiedOutcome,
      flat_closed_form_cost_per_verified_outcome: fair.proxy.estimatedCostPerVerifiedOutcome,
      v09_cost_per_verified_outcome: v09.proxy.estimatedCostPerVerifiedOutcome,
      v10_cost_per_verified_outcome: v10.proxy.estimatedCostPerVerifiedOutcome,
      v10_vs_flat_reduction_fraction: vsFlat.proxyReductionFraction,
      v10_vs_v09_reduction_fraction: vsV09.proxyReductionFraction,
      v10_vs_flat_closed_form_reduction_fraction: vsFair.proxyReductionFraction,
      ops_per_verified_outcome: { flat: flat.opsPerVerifiedOutcome, flat_closed_form: fair.opsPerVerifiedOutcome, v09: v09.opsPerVerifiedOutcome, v10: v10.opsPerVerifiedOutcome },
      ops_v10_vs_flat_reduction_fraction: vsFlat.opsReductionFraction,
      ops_v10_vs_v09_reduction_fraction: vsV09.opsReductionFraction,
      saving_baselines: savingBaselines.map((item) => item.id),
      no_saving_baselines: noSaving.map((item) => item.id),
      per_workload: perWorkload.map((item) => ({ id: item.id, flat: item.arms.flat!.proxy, flat_closed_form: item.arms["flat-closed-form"]!.proxy, v09: item.arms["hierarchical-v0.9"]!.proxy, v10: item.arms["hierarchical-v1.0"]!.proxy })),
      customer_benefit: customer,
    },
    workloads,
    roadmap: [
      { code: "V0.9", name: "Adaptive multiscale execution", mark: "RECORDED" },
      { code: "V1.0", name: "Recursive verified memory", mark: "CURRENT" },
      { code: "V1.1", name: "Hardware correspondence", mark: "PROPOSED" },
    ],
    frozen_files: first.frozen,
    verdict,
    question: {
      id: "Q1",
      prompt: "Does hierarchical V1.0 deliver strictly fewer operations per verified outcome AND a strictly lower proxy cost per verified outcome than the frozen hierarchical V0.9 arm, bit-exact, with every probe rejected and every cost counted?",
      verdict,
    },
    replay: { command: V10_REPLAY_COMMAND, check: V10_CHECK_COMMAND },
    hash_note: "fixture_sha256 is the SHA-256 of the canonical JSON body with that field removed. preregistrationHash was sealed before any arm ran.",
  };
  const sealed = seal(body, "fixture_sha256");
  return { text: sealed.text, hash: sealed.hash, fileSha256: sha256Text(sealed.text), preregText: prereg.text, preregHash: prereg.hash, preregFileSha256: prereg.fileSha256 };
}

/** Replay the recorded V0.9 schedule through this driver and compare with the committed V0.9 fixture. */
export function v09ParityAgainstFixture(): { readonly matches: boolean; readonly detail: string } {
  const recorded = JSON.parse(readFileSync(join(repoRoot(), V09_FIXTURE_PATH), "utf8")) as {
    aggregate: Record<string, { totalOps: number; proxy: { numerator: number } }>;
  };
  const replay = replayV09Schedule(buildVirtualSiliconV09Tasks() as unknown as Readonly<Record<string, readonly TaskLike[]>>);
  const sum = (pick: (item: (typeof replay)[number]) => number) => replay.reduce((total, item) => total + pick(item), 0);
  const got = { flatOps: sum((item) => item.flat.totalOps), flatNumerator: sum((item) => item.flat.numerator), v09Ops: sum((item) => item.v09.totalOps), v09Numerator: sum((item) => item.v09.numerator) };
  const want = {
    flatOps: recorded.aggregate.flat!.totalOps,
    flatNumerator: recorded.aggregate.flat!.proxy.numerator,
    v09Ops: recorded.aggregate["hierarchical-v0.9"]!.totalOps,
    v09Numerator: recorded.aggregate["hierarchical-v0.9"]!.proxy.numerator,
  };
  const matches = got.flatOps === want.flatOps && got.flatNumerator === want.flatNumerator && got.v09Ops === want.v09Ops && got.v09Numerator === want.v09Numerator;
  return { matches, detail: `V0.9 schedule replayed through the V1.0 driver: flat ${got.flatOps} ops / proxy numerator ${got.flatNumerator}; V0.9 ${got.v09Ops} ops / proxy numerator ${got.v09Numerator}. Recorded V0.9 fixture: flat ${want.flatOps} / ${want.flatNumerator}; V0.9 ${want.v09Ops} / ${want.v09Numerator}.` };
}
