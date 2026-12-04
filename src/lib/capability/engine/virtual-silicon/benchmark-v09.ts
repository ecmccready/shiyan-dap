/**
 * Virtual Silicon V0.9. Adaptive multiscale execution on the V0.8 Level 2 supercluster.
 * Three arms on the same fresh tasks: flat (V0.8 flat reference), hierarchical V0.8 (unchanged),
 * and hierarchical V0.9 (commit in place + bounded verified `.self()` reuse + parent autonomy).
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
import { step, type VertexState } from "./cell";
import { addAccounting, blankAccounting, subtractAccounting } from "./accounting-v08";
import { CELL_COUNT, CHILD_COUNT, assertSealRejectsPrivateRead, createLevel1Children, portWords } from "./cluster-v08";
import { INTER_CLUSTER_BONDS, assertUndeclaredRouteRejected } from "./routing-v08";
import { Level2Supercluster, driveFlatSupercluster } from "./hierarchy-v08";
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
import {
  COMMIT_IN_PLACE_RULE,
  CONTROL_RULE,
  Level2SuperclusterV09,
  assertV09SealRejectsPrivateRead,
  createV09Children,
  type Action,
  type AuditWitness,
} from "./hierarchy-v09";
import {
  CAPACITY_RULE,
  CONDITION_KEY,
  CURRENT_GENERATION,
  ENTRY_RULE,
  LOOKUP_OPS,
  MEMORY_CAPACITY,
  REUSE_RULE,
  SOUNDNESS_RULE,
  VERIFY_OPS,
  WRITE_OPS,
  SelfMemory,
  assertMemoryLedger,
  assertVertexClosedForm,
  deriveEntry,
  type MemoryCounters,
  type SelfEntry,
} from "./self-memory-v09";
import {
  AUTONOMY_RULE,
  AutonomyController,
  EVIDENCE_COUNT_OPS,
  REPROBE_AFTER_EPOCHS,
  THRESHOLD_DENOMINATOR,
  THRESHOLD_NUMERATOR,
  WARMUP_EPOCHS,
  evidenceFrom,
  type DecisionRecord,
} from "./autonomy-v09";
import {
  EPOCHS,
  FRESH_SEEDS,
  TASKS_PER_EPOCH,
  WORKLOADS,
  buildVirtualSiliconV09Tasks,
  distinctIdentities,
  type V09Task,
  type WorkloadId,
} from "./suite-v09";

export const V09_FIXTURE_PATH = "fixtures/capability/virtual-silicon-v0.9.json";
export const V09_PREREG_PATH = "fixtures/capability/virtual-silicon-v0.9-prereg.json";
export const V09_REPLAY_COMMAND = "npm run virtual-silicon:v0.9-benchmark";
export const V09_CHECK_COMMAND = "npm run check:virtual-silicon-v0.9";
export const V09_STATUS = "RECORDED — SOFTWARE ADAPTIVE MULTISCALE EXECUTION TEST";

export const PRIMARY_RULE =
  "PRIMARY success. Pooled over the three pre-declared workloads, hierarchical V0.9 operations per verified outcome are STRICTLY less than flat and STRICTLY less than hierarchical V0.8. The integer tests are v09Ops * flatVerified < flatOps * v09Verified and v09Ops * v08Verified < v08Ops * v09Verified. In addition every task on every arm is bit-exact against the flat reference (the flat reference itself matches a pure V0 recomputation), 100% of probes are rejected (every V0 unverified probe and every adversarial memory probe), every level, message, memory, control, and decision cost is inside totalOps, and every reuse passed identity, conditions, generation, and the witness chain. If all hold, the verdict is MET. If the counts are finite and any part fails, the verdict is NOT MET. If an arm has no verified outcome or the repeat run disagrees, the verdict is INSUFFICIENT_EVIDENCE. The verdict is not revised after the arms run.";

export const CORRECTNESS_RULE =
  "The flat arm is the reference. It is the V0.8 flat 16-cell driver. Its cells are checked against a pure reference that calls the V0 step and foldReceived directly. Every other arm is compared to the flat arm on all 16 cell states, faces, and folded outcomes, on the four Level 1 committed views, and on the Level 2 view. On a verified reuse the cell words come from the record and the faces from the face-sum identity applied to the checked port words; they are compared to the flat cells like any computed task. A task is a verified outcome when every word matches and all 16 V0 probes are rejected.";

export const TOTAL_OPS_RULE =
  "totalOps is the sum of the level 0, level 1, and level 2 ledgers. Each ledger is the V0.8 sum (vertex, face, outcome, local communication, route, feature crossing, publish, parent read, aggregation, probe, verify, 4D-SCP stub) plus the V0.9 terms: memory lookup, memory verification (the witness chain), memory write, eviction, LRU touch, adversarial probe harness, control words, evidence reads, evidence counters, and decision operations. Memory and probe-harness costs sit at level 1, where the records live. Control, evidence reads, evidence counters, and decisions sit at level 2. The 4D-SCP stub is not called. BarrierNode and edge nodes are off.";

export const ABLATION_RULE =
  "Ablations run on the same tasks and are reported, not used for the verdict. reduction-only: commit in place, no memory, no autonomy. memory-only: the V0.8 publish and parent-read ledger with the same bounded memory and the same autonomy. no-autonomy: commit in place and memory with REUSE_AND_RECORD fixed for every epoch. v0.8-parity: the V0.9 unit code with the V0.8 ledger, no memory, and no autonomy; it must reproduce the V0.8 hierarchical totals exactly, which checks that the V0.9 units changed nothing but the declared mechanisms.";

export const FLAT_MEMORY_NOTE =
  "Flat has no memory. A V0.9 win over flat on a repeat workload is a reuse advantage that the hierarchy enables (each Level 1 child owns a bounded record and the Level 2 parent decides when to use it). It is not an advantage of the hierarchy alone. Level 0 work is identical on every computed task, so the overhead reduction alone cannot beat flat.";

export const DECISIONS = [
  "V0.9 adds no architectural level. Level 0 is the frozen V0.7 cell, Level 1 and Level 2 keep the V0.8 shape: four ports, six edges, load, step, commit, accept, fold, accounting. The V0.9 units are new classes in new files; V0 through V0.8 files are imported and never edited.",
  "One overhead reduction: commit in place. The duplicated 11-word publish copy and the 11-word parent range read at Level 1 and Level 2 are removed; a 1-operation commit flag replaces them. The function computed is unchanged, so no new reference function is needed.",
  "Memory: each of the four Level 1 child slots owns a bounded `.self()` record store, capacity 8, least recently used eviction. Records persist across tasks within a workload. They are cleared between workloads.",
  "Reuse requires identity, conditions, generation, and an independent witness chain recomputed from the inbound features. The record never certifies itself. The chain cost is counted on every lookup that finds a candidate.",
  "Autonomy: the Level 2 parent picks REUSE_AND_RECORD or COMPUTE_ONLY for the next epoch from measured verified hits and lookups, with a 2-epoch warm-up, a fixed 1/4 threshold, and a re-probe after 2 compute-only epochs.",
  "Adversarial memory probes run once per memory arm per workload, at the end of epoch 1: poisoned output word, poisoned but internally consistent record, stale generation, mismatched condition key, and mismatched identity. All must be rejected. One unmodified control entry must be accepted, so the gate is shown not to reject everything. Their costs are charged to the arm.",
  "Workloads: K = 6 epochs of 4 tasks. repeat-cycle is the demonstration task. hot-cold mixes 2 repeating and 2 new tasks per epoch. no-repeat never repeats. The verdict uses the pooled aggregate. Each workload is reported.",
  "Fresh seeds: 11 seeds that are not 9 or 13 and do not appear in any earlier capability fixture. The check script reads every fixture and asserts disjointness.",
  "Economic proxy: the frozen V0.3 weights 1 per software operation and 2 per memory operation, labeled proxy, not market price. Memory operations are the V0 probe retrieve and verify plus every V0.9 memory lookup, verification, write, eviction, touch, and probe-harness operation. No revenue is claimed.",
  "BarrierNode is off. Skip-and-recovery is off. Edge nodes are off. The 4D-SCP STUB keeps its label and is not called; the face-sum identity in the witness chain is recomputed in software.",
  "V1.0 Recursive verified memory and V1.1 Hardware correspondence stay PROPOSED. V0.9 includes a small bounded memory; V1.0 would extend it.",
] as const;

const FROZEN_FILES = [
  "fixtures/capability/virtual-silicon-v0.json",
  "fixtures/capability/virtual-silicon-v0-prereg.json",
  "fixtures/capability/virtual-silicon-v0.1.json",
  "fixtures/capability/virtual-silicon-v0.1-prereg.json",
  "fixtures/capability/virtual-silicon-v0.2.json",
  "fixtures/capability/virtual-silicon-v0.2-prereg.json",
  "fixtures/capability/virtual-silicon-v0.3.json",
  "fixtures/capability/virtual-silicon-v0.3-prereg.json",
  "fixtures/capability/virtual-silicon-v0.3-rtl.json",
  "fixtures/capability/virtual-silicon-v0.4.json",
  "fixtures/capability/virtual-silicon-v0.4-prereg.json",
  "fixtures/capability/virtual-silicon-v0.5.json",
  "fixtures/capability/virtual-silicon-v0.5-prereg.json",
  "fixtures/capability/virtual-silicon-v0.6.json",
  "fixtures/capability/virtual-silicon-v0.6-prereg.json",
  "fixtures/capability/virtual-silicon-v0.7.json",
  "fixtures/capability/virtual-silicon-v0.7-prereg.json",
  "fixtures/capability/virtual-silicon-v0.8.json",
  "fixtures/capability/virtual-silicon-v0.8-prereg.json",
  "src/lib/capability/engine/barrier-node.ts",
  "src/lib/capability/engine/virtual-silicon/accounting-v08.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v01.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v02.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v03.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v04.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v05.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v06.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v07.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v08.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark.ts",
  "src/lib/capability/engine/virtual-silicon/cell.ts",
  "src/lib/capability/engine/virtual-silicon/cluster-v04.ts",
  "src/lib/capability/engine/virtual-silicon/cluster-v08.ts",
  "src/lib/capability/engine/virtual-silicon/edge-nodes-v05.ts",
  "src/lib/capability/engine/virtual-silicon/edge-nodes-v06.ts",
  "src/lib/capability/engine/virtual-silicon/hierarchy-v08.ts",
  "src/lib/capability/engine/virtual-silicon/memory.ts",
  "src/lib/capability/engine/virtual-silicon/routing-v08.ts",
  "src/lib/capability/engine/virtual-silicon/scp-stub.ts",
  "src/lib/capability/engine/virtual-silicon/skip-recovery.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v01.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v02.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v03.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v04.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v05.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v06.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v07.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v08.ts",
  "src/lib/capability/engine/virtual-silicon/suite.ts",
  "src/lib/capability/engine/virtual-silicon/tetrahedral-unit-v07.ts",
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

type Ledger = {
  readonly base: UnitAccounting;
  readonly memLookupOps: number;
  readonly memVerifyOps: number;
  readonly memWriteOps: number;
  readonly memEvictOps: number;
  readonly memTouchOps: number;
  readonly probeHarnessOps: number;
  readonly controlOps: number;
  readonly controlMessages: number;
  readonly evidenceReadOps: number;
  readonly evidenceReads: number;
  readonly evidenceCountOps: number;
  readonly decisionOps: number;
};

const EXTRA_KEYS = [
  "memLookupOps",
  "memVerifyOps",
  "memWriteOps",
  "memEvictOps",
  "memTouchOps",
  "probeHarnessOps",
  "controlOps",
  "controlMessages",
  "evidenceReadOps",
  "evidenceReads",
  "evidenceCountOps",
  "decisionOps",
] as const;

function blankLedger(): Ledger {
  return {
    base: blankAccounting(),
    memLookupOps: 0,
    memVerifyOps: 0,
    memWriteOps: 0,
    memEvictOps: 0,
    memTouchOps: 0,
    probeHarnessOps: 0,
    controlOps: 0,
    controlMessages: 0,
    evidenceReadOps: 0,
    evidenceReads: 0,
    evidenceCountOps: 0,
    decisionOps: 0,
  };
}

function ledger(base: UnitAccounting, extra: Partial<Omit<Ledger, "base">> = {}): Ledger {
  return { ...blankLedger(), ...extra, base };
}

function addLedger(left: Ledger, right: Ledger): Ledger {
  const out: { -readonly [Key in keyof Ledger]: Ledger[Key] } = { ...blankLedger(), base: addAccounting(left.base, right.base) };
  for (const key of EXTRA_KEYS) out[key] = left[key] + right[key];
  return out;
}

function memoryTermOps(item: Ledger): number {
  return item.memLookupOps + item.memVerifyOps + item.memWriteOps + item.memEvictOps + item.memTouchOps + item.probeHarnessOps;
}

function totalOf(item: Ledger): number {
  return totalFromAccounting(item.base) + memoryTermOps(item) + item.controlOps + item.evidenceReadOps + item.evidenceCountOps + item.decisionOps;
}

function interOpsOf(item: Ledger): number {
  return interLevelOps(item.base) + item.controlOps + item.evidenceReadOps;
}

function interMessagesOf(item: Ledger): number {
  return interLevelMessages(item.base) + item.controlMessages + item.evidenceReads;
}

/** Proxy memory operations: V0 probe retrieve and verify plus every V0.9 memory term. */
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
// Shared task pieces (same protocol as V0.8)

function messagesFor(task: V09Task): PortMessages {
  const ports: number[][] = [];
  for (let cluster = 0; cluster < CHILD_COUNT; cluster += 1) {
    const cells = task.cells.filter((cell) => cell.cluster === cluster).sort((left, right) => left.cell - right.cell);
    ports.push(portWords(cells));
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
    const retrieved = memory.retrieve(cell.futureProbe);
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

function referenceWitnesses(task: V09Task): AuditWitness[] {
  const witnesses: AuditWitness[] = [];
  for (let cluster = 0; cluster < CHILD_COUNT; cluster += 1) {
    const cells = task.cells.filter((cell) => cell.cluster === cluster).sort((left, right) => left.cell - right.cell);
    const computed = cells.map((cell) => step(cell.features));
    for (let index = 0; index < cells.length; index += 1) {
      const received: number[] = [];
      for (const bond of FOUR_CELL.bonds) {
        if (bond.b === index) received.push(edgePayload(computed[bond.a]!.state, bond.aEdge));
        if (bond.a === index) received.push(edgePayload(computed[bond.b]!.state, bond.bEdge));
      }
      const folded = foldReceived(computed[index]!.outcome, received);
      const state: VertexState = computed[index]!.state;
      const faces: VertexState = computed[index]!.faces;
      witnesses.push({ state, faces, outcome: folded.outcome });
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
  readonly childTasks: number;
};

function runFlat(task: V09Task): { outcome: TaskOutcome; reference: Reference } {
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
    outcome: { levels, verified: probes.rejected === CELL_COUNT, exact: CELL_COUNT, faces: 0, v0Probes: probes.rejected, hits: 0, childTasks: 0 },
    reference: { witnesses, clusterViews: drive.clusterViews, level2: drive.level2 },
  };
}

function audit(
  witnesses: readonly AuditWitness[],
  clusterViews: readonly ViewWords[],
  level2: ViewWords,
  reference: Reference,
): { exact: number; faces: number; clustersMatch: boolean; level2Match: boolean; l0: number; l1: number; l2: number } {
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

function runV08(task: V09Task, reference: Reference): TaskOutcome {
  const messages = messagesFor(task);
  const cells = freshCells();
  const children = createLevel1Children(cells);
  const parent = new Level2Supercluster(children);
  parent.load(messages);
  parent.step();
  const view = parent.commit();
  const probes = rejectProbes(task.cells);
  const checked = audit(cells.map((cell) => cell.witness()), children.map((child) => child.commit()), view, reference);
  const cellCost = cells.reduce((sum, cell) => addAccounting(sum, cell.accounting()), blankAccounting());
  const clusterCost = children.reduce((sum, child) => addAccounting(sum, child.accounting()), blankAccounting());
  const parentCost = parent.accounting();
  const levels: Levels = {
    0: ledger(addAccounting(cellCost, { ...blankAccounting(), probeOps: probes.ops, verifyOps: checked.l0 })),
    1: ledger(addAccounting(subtractAccounting(clusterCost, cellCost), { ...blankAccounting(), verifyOps: checked.l1 })),
    2: ledger(addAccounting(subtractAccounting(parentCost, clusterCost), { ...blankAccounting(), verifyOps: checked.l2 })),
  };
  const verified = checked.exact === CELL_COUNT && checked.faces === 0 && checked.clustersMatch && checked.level2Match && probes.rejected === CELL_COUNT;
  return { levels, verified, exact: checked.exact, faces: checked.faces, v0Probes: probes.rejected, hits: 0, childTasks: 0 };
}

// ---------------------------------------------------------------------------
// V0.9-style arms

export type V09Config = {
  readonly commitInPlace: boolean;
  readonly memory: boolean;
  readonly autonomy: boolean;
};

export const ARM_CONFIGS = {
  "hierarchical-v0.9": { commitInPlace: true, memory: true, autonomy: true },
  "reduction-only": { commitInPlace: true, memory: false, autonomy: false },
  "memory-only": { commitInPlace: false, memory: true, autonomy: true },
  "no-autonomy": { commitInPlace: true, memory: true, autonomy: false },
  "v0.8-parity": { commitInPlace: false, memory: false, autonomy: false },
} as const satisfies Record<string, V09Config>;

export type V09ArmId = keyof typeof ARM_CONFIGS;

type ArmState = {
  readonly config: V09Config;
  readonly memories: readonly (SelfMemory | null)[];
  readonly controller: AutonomyController | null;
  epochStart: MemoryCounters[];
  probeReport: ProbeReport | null;
};

function snapshot(memories: readonly (SelfMemory | null)[]): MemoryCounters[] {
  return memories.map((memory) => ({ ...(memory ? memory.counters : new SelfMemory().counters) }));
}

function counterDelta(before: readonly MemoryCounters[], after: readonly MemoryCounters[]): MemoryCounters {
  const out = { ...before[0]! };
  for (const key of Object.keys(out) as (keyof MemoryCounters)[]) {
    let value = 0;
    for (let index = 0; index < after.length; index += 1) value += after[index]![key] - before[index]![key];
    out[key] = value;
  }
  return out;
}

function newArmState(config: V09Config): ArmState {
  const memories = Array.from({ length: CHILD_COUNT }, () => (config.memory ? new SelfMemory() : null));
  return {
    config,
    memories,
    controller: config.memory && config.autonomy ? new AutonomyController() : null,
    epochStart: snapshot(memories),
    probeReport: null,
  };
}

export type ProbeCase = {
  readonly id: "poisoned-output" | "poisoned-consistent" | "stale-generation" | "mismatched-condition" | "mismatched-identity" | "valid-control";
  readonly expect: "rejected" | "accepted";
  readonly result: "rejected" | "accepted" | "miss";
  readonly reasons: readonly string[];
  readonly ops: number;
  readonly passed: boolean;
};

export type ProbeReport = { readonly cases: readonly ProbeCase[]; readonly ops: number; readonly rejected: number; readonly adversarial: number };

function runMemoryProbes(memory: SelfMemory): ProbeReport {
  const base = memory.newestEntry();
  if (!base) throw new Error("no record exists for the memory probes");
  const inbound = base.identity;
  const forgedStates = base.cells.map((cell, index) => (index === 0
    ? [((cell.state[0] + 1) & 65535), cell.state[1], cell.state[2], cell.state[3]] as const
    : cell.state));
  const variants: { id: ProbeCase["id"]; expect: ProbeCase["expect"]; entry: SelfEntry }[] = [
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
    cases.push({ id: variant.id, expect: variant.expect, result, reasons, ops: caseOps, passed: result === variant.expect });
  }
  const adversarial = cases.filter((item) => item.expect === "rejected");
  return { cases, ops, rejected: adversarial.filter((item) => item.result === "rejected").length, adversarial: adversarial.length };
}

function runV09(task: V09Task, reference: Reference, state: ArmState): TaskOutcome {
  const messages = messagesFor(task);
  const cells = freshCells();
  const { config } = state;
  const action: Action | null = config.memory ? (state.controller ? state.controller.action() : "REUSE_AND_RECORD") : null;
  const defaultAction: Action = config.memory && !config.autonomy ? "REUSE_AND_RECORD" : "COMPUTE_ONLY";
  const children = createV09Children(cells, { commitInPlace: config.commitInPlace }, state.memories, defaultAction);
  const parent = new Level2SuperclusterV09(children, { commitInPlace: config.commitInPlace }, state.controller ? action : null);
  const before = snapshot(state.memories);
  parent.load(messages);
  parent.step();
  const view = parent.commit();
  const after = snapshot(state.memories);
  const delta = counterDelta(before, after);
  const probes = rejectProbes(task.cells);
  const witnesses = children.flatMap((child) => [...child.auditWitnesses()]);
  const checked = audit(witnesses, children.map((child) => child.commit()), view, reference);
  const cellCost = children.reduce((sum, child) => addAccounting(sum, child.cellAccounting()), blankAccounting());
  const clusterCost = children.reduce((sum, child) => addAccounting(sum, child.accounting()), blankAccounting());
  const hits = children.filter((child) => child.path() === "hit").length;
  if (action === "COMPUTE_ONLY" && (hits !== 0 || delta.lookups !== 0 || delta.writes !== 0)) throw new Error("COMPUTE_ONLY performed a lookup or a write");
  if (delta.verifiedHits !== hits) throw new Error("hit count disagrees with the memory counters");
  const evidenceCountOps = state.controller ? (delta.lookups + delta.verifiedHits) * EVIDENCE_COUNT_OPS : 0;
  let level1Extra: Partial<Omit<Ledger, "base">> = {
    memLookupOps: delta.lookupOps,
    memVerifyOps: delta.verifyOps,
    memWriteOps: delta.writeOps,
    memEvictOps: delta.evictOps,
    memTouchOps: delta.touchOps,
  };
  let level2Extra: Partial<Omit<Ledger, "base">> = {
    controlOps: parent.controlOps(),
    controlMessages: parent.controlOps() / 2,
    evidenceCountOps,
  };
  const endOfEpoch = task.slot === TASKS_PER_EPOCH - 1;
  if (endOfEpoch && state.controller && task.epoch < EPOCHS - 1) {
    const now = snapshot(state.memories);
    const decisionOps = state.controller.decide(task.epoch, evidenceFrom(state.epochStart, now));
    state.epochStart = now;
    level2Extra = { ...level2Extra, evidenceReadOps: 16, evidenceReads: 8, decisionOps: decisionOps - 16 };
  } else if (endOfEpoch) {
    state.epochStart = snapshot(state.memories);
  }
  if (endOfEpoch && task.epoch === 1 && config.memory) {
    const report = runMemoryProbes(state.memories[0]!);
    state.probeReport = report;
    level1Extra = { ...level1Extra, probeHarnessOps: report.ops };
  }
  const levels: Levels = {
    0: ledger(addAccounting(cellCost, { ...blankAccounting(), probeOps: probes.ops, verifyOps: checked.l0 })),
    1: ledger(addAccounting(subtractAccounting(clusterCost, cellCost), { ...blankAccounting(), verifyOps: checked.l1 }), level1Extra),
    2: ledger(addAccounting(parent.ownAccounting(), { ...blankAccounting(), verifyOps: checked.l2 }), level2Extra),
  };
  const verified = checked.exact === CELL_COUNT && checked.faces === 0 && checked.clustersMatch && checked.level2Match && probes.rejected === CELL_COUNT;
  return { levels, verified, exact: checked.exact, faces: checked.faces, v0Probes: probes.rejected, hits, childTasks: CHILD_COUNT };
}

// ---------------------------------------------------------------------------
// Totals

type ArmId = "flat" | "hierarchical-v0.8" | V09ArmId;
export const PRIMARY_ARMS = ["flat", "hierarchical-v0.8", "hierarchical-v0.9"] as const;
export const ABLATION_ARMS = ["reduction-only", "memory-only", "no-autonomy"] as const;
const ALL_ARMS: readonly ArmId[] = ["flat", "hierarchical-v0.8", "hierarchical-v0.9", "reduction-only", "memory-only", "no-autonomy", "v0.8-parity"];

type EpochTotals = { ops: number; verified: number; tasks: number; hits: number; childTasks: number };

type ArmTotals = {
  levels: Levels;
  verified: number;
  exact: number;
  faces: number;
  v0Probes: number;
  tasks: number;
  cells: number;
  hits: number;
  childTasks: number;
  epochs: EpochTotals[];
};

function blankTotals(): ArmTotals {
  return {
    levels: blankLevels(),
    verified: 0,
    exact: 0,
    faces: 0,
    v0Probes: 0,
    tasks: 0,
    cells: 0,
    hits: 0,
    childTasks: 0,
    epochs: Array.from({ length: EPOCHS }, () => ({ ops: 0, verified: 0, tasks: 0, hits: 0, childTasks: 0 })),
  };
}

function accumulate(total: ArmTotals, task: V09Task, outcome: TaskOutcome): void {
  total.levels = addLevels(total.levels, outcome.levels);
  total.verified += outcome.verified ? 1 : 0;
  total.exact += outcome.exact;
  total.faces += outcome.faces;
  total.v0Probes += outcome.v0Probes;
  total.tasks += 1;
  total.cells += CELL_COUNT;
  total.hits += outcome.hits;
  total.childTasks += outcome.childTasks;
  const epoch = total.epochs[task.epoch]!;
  epoch.ops += totalOf(sumLevels(outcome.levels));
  epoch.verified += outcome.verified ? 1 : 0;
  epoch.tasks += 1;
  epoch.hits += outcome.hits;
  epoch.childTasks += outcome.childTasks;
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
  return {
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
    memLookupOps: item.memLookupOps,
    memVerifyOps: item.memVerifyOps,
    memWriteOps: item.memWriteOps,
    memEvictOps: item.memEvictOps,
    memTouchOps: item.memTouchOps,
    probeHarnessOps: item.probeHarnessOps,
    controlOps: item.controlOps,
    evidenceReadOps: item.evidenceReadOps,
    evidenceCountOps: item.evidenceCountOps,
    decisionOps: item.decisionOps,
  };
}

function channelsSum(item: ReturnType<typeof ledgerRecord>): number {
  return item.cellComputeOps + item.featureCrossingOps + item.publishOps + item.parentReadOps + item.routeOps + item.aggregationOps
    + item.probeOps + item.verifyOps + item.memLookupOps + item.memVerifyOps + item.memWriteOps + item.memEvictOps + item.memTouchOps
    + item.probeHarnessOps + item.controlOps + item.evidenceReadOps + item.evidenceCountOps + item.decisionOps;
}

function armRecord(id: ArmId, total: ArmTotals, memory: MemoryCounters | null, probes: ProbeReport | null, decisions: readonly DecisionRecord[]) {
  const summed = sumLevels(total.levels);
  const totalOps = totalOf(summed);
  const levels = ([0, 1, 2] as const).map((level) => ({ level, ...ledgerRecord(total.levels[level]) }));
  const channelsOk = levels.every((level) => channelsSum(level) === level.totalOps)
    && levels.reduce((sum, level) => sum + level.totalOps, 0) === totalOps;
  if (summed.base.scpStubOps !== 0) throw new Error("the 4D-SCP stub was called");
  const eligible = memory ? memory.lookups : 0;
  return {
    id,
    totalOps,
    opsPerVerifiedOutcome: per(totalOps, total.verified),
    verifiedOutcomes: total.verified,
    verifiedRatio: `${total.verified}/${total.tasks}`,
    bitExactMatches: total.exact,
    bitExactRatio: `${total.exact}/${total.cells}`,
    faceMismatches: total.faces,
    v0ProbesRejected: total.v0Probes,
    v0ProbeRatio: `${total.v0Probes}/${total.cells}`,
    memoryProbesRejected: probes ? probes.rejected : 0,
    memoryProbesAdversarial: probes ? probes.adversarial : 0,
    memoryProbeCases: probes ? probes.cases : [],
    tasks: total.tasks,
    cells: total.cells,
    interLevelOps: interOpsOf(summed),
    interLevelMessages: interMessagesOf(summed),
    channelsSumToTotal: channelsOk,
    levels,
    memory: memory
      ? {
        capacityPerChild: MEMORY_CAPACITY,
        childSlots: CHILD_COUNT,
        eligibleLookups: eligible,
        candidates: memory.candidates,
        verifiedHits: memory.verifiedHits,
        misses: memory.misses,
        liveRejections: memory.rejections,
        rejectedIdentity: memory.rejectedIdentity,
        rejectedCondition: memory.rejectedCondition,
        rejectedStale: memory.rejectedStale,
        rejectedWitness: memory.rejectedWitness,
        writes: memory.writes,
        evictions: memory.evictions,
        reuseRate: eligible > 0 ? round12(memory.verifiedHits / eligible) : null,
        reuseRateFraction: `${memory.verifiedHits}/${eligible}`,
        childComputationsAvoided: total.hits,
        cellComputationsAvoided: total.hits * 4,
      }
      : null,
    decisions,
    epochs: total.epochs.map((epoch, index) => ({
      epoch: index,
      ops: epoch.ops,
      verifiedOutcomes: epoch.verified,
      tasks: epoch.tasks,
      opsPerVerifiedOutcome: per(epoch.ops, epoch.verified),
      childHits: epoch.hits,
      action: decisions.length > 0 ? (index === 0 ? "REUSE_AND_RECORD" : decisions[index - 1]!.nextAction) : null,
    })),
    proxy: proxyRecord(totalOps, proxyMemoryOps(summed), total.verified),
  };
}

type ArmRecord = ReturnType<typeof armRecord>;

function workloadRecord(id: WorkloadId, tasks: readonly V09Task[]) {
  assertSealed();
  const totals = Object.fromEntries(ALL_ARMS.map((arm) => [arm, blankTotals()])) as Record<ArmId, ArmTotals>;
  const states = Object.fromEntries((Object.keys(ARM_CONFIGS) as V09ArmId[]).map((arm) => [arm, newArmState(ARM_CONFIGS[arm])])) as Record<V09ArmId, ArmState>;
  let parityMatches = 0;
  for (const task of tasks) {
    const flat = runFlat(task);
    accumulate(totals.flat, task, flat.outcome);
    const v08 = runV08(task, flat.reference);
    accumulate(totals["hierarchical-v0.8"], task, v08);
    for (const arm of Object.keys(ARM_CONFIGS) as V09ArmId[]) {
      const outcome = runV09(task, flat.reference, states[arm]);
      accumulate(totals[arm], task, outcome);
      if (arm === "v0.8-parity" && totalOf(sumLevels(outcome.levels)) === totalOf(sumLevels(v08.levels))) parityMatches += 1;
    }
  }
  const arms = ALL_ARMS.map((arm) => {
    const state = arm in states ? states[arm as V09ArmId] : null;
    const memory = state && state.config.memory ? counterDelta(state.memories.map(() => new SelfMemory().counters), state.memories.map((item) => item!.counters)) : null;
    return armRecord(arm, totals[arm], memory, state ? state.probeReport : null, state && state.controller ? state.controller.log : []);
  });
  const workload = WORKLOADS.find((item) => item.id === id)!;
  return {
    id,
    kind: workload.kind,
    profile: workload.profile,
    epochs: EPOCHS,
    tasksPerEpoch: TASKS_PER_EPOCH,
    tasks: tasks.length,
    distinctTasks: distinctIdentities(tasks),
    seeds: [...workload.hotSeeds, ...workload.coldSeeds],
    parity: { matches: parityMatches, tasks: tasks.length, exact: parityMatches === tasks.length },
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
  const totalOps = arms.reduce((sum, arm) => sum + arm.totalOps, 0);
  const verified = arms.reduce((sum, arm) => sum + arm.verifiedOutcomes, 0);
  const tasks = arms.reduce((sum, arm) => sum + arm.tasks, 0);
  const memoryOps = arms.reduce((sum, arm) => sum + arm.proxy.memoryOps, 0);
  const levels = [0, 1, 2].map((level) => ({
    level,
    totalOps: arms.reduce((sum, arm) => sum + arm.levels[level]!.totalOps, 0),
    interLevelOps: arms.reduce((sum, arm) => sum + arm.levels[level]!.interLevelOps, 0),
  }));
  const hits = arms.reduce((sum, arm) => sum + (arm.memory ? arm.memory.verifiedHits : 0), 0);
  const eligible = arms.reduce((sum, arm) => sum + (arm.memory ? arm.memory.eligibleLookups : 0), 0);
  const rejections = arms.reduce((sum, arm) => sum + (arm.memory ? arm.memory.liveRejections : 0), 0);
  return {
    id,
    totalOps,
    verifiedOutcomes: verified,
    tasks,
    opsPerVerifiedOutcome: per(totalOps, verified),
    interLevelOps: arms.reduce((sum, arm) => sum + arm.interLevelOps, 0),
    interLevelMessages: arms.reduce((sum, arm) => sum + arm.interLevelMessages, 0),
    levels,
    bitExact: arms.every((arm) => arm.bitExactMatches === arm.cells && arm.faceMismatches === 0),
    allVerified: verified === tasks,
    v0ProbesRejected: arms.every((arm) => arm.v0ProbesRejected === arm.cells),
    memoryProbesRejected: arms.reduce((sum, arm) => sum + arm.memoryProbesRejected, 0),
    memoryProbesAdversarial: arms.reduce((sum, arm) => sum + arm.memoryProbesAdversarial, 0),
    controlProbePassed: arms.every((arm) => arm.memoryProbeCases.every((item) => item.passed)),
    channelsSumToTotal: arms.every((arm) => arm.channelsSumToTotal),
    reuse: eligible > 0 ? { verifiedHits: hits, eligibleLookups: eligible, rate: round12(hits / eligible), fraction: `${hits}/${eligible}`, liveRejections: rejections } : null,
    proxy: proxyRecord(totalOps, memoryOps, verified),
  };
}

// ---------------------------------------------------------------------------
// Preregistration

function frozenHashes(): { readonly path: string; readonly sha256: string }[] {
  const root = repoRoot();
  if (!readFileSync(join(root, "package.json"), "utf8").includes("check:virtual-silicon-v0.8")) throw new Error("repo root resolution drifted");
  return FROZEN_FILES.map((path) => ({ path, sha256: sha256Text(readFileSync(join(root, path), "utf8")) }));
}

function scheduleRecord(schedule: Readonly<Record<WorkloadId, readonly V09Task[]>>) {
  return WORKLOADS.flatMap((workload) => schedule[workload.id].map((task) => ({
    workload: task.workload,
    taskId: task.taskId,
    epoch: task.epoch,
    slot: task.slot,
    role: task.role,
    seed: task.seed,
    unique: task.unique,
    signature_sha256: sha256Text(task.signature),
  })));
}

export function preregistrationBody(schedule = buildVirtualSiliconV09Tasks()) {
  const full = WORKLOADS.flatMap((workload) => schedule[workload.id].map((task) => ({
    taskId: task.taskId,
    cells: task.cells.map((cell) => ({ index: cell.index, features: [...cell.features], futureProbe: [...cell.futureProbe] })),
  })));
  return {
    format: "virtual-silicon-v0.9-preregistration",
    milestone: "V0.9",
    title: "Adaptive multiscale execution",
    status: "PRE-REGISTERED",
    results_forbidden_in_this_file: true,
    software_simulation_only: true,
    physical_fpga: false,
    physical_asic: false,
    power: "needs real board",
    acquisition_gate: "LOCKED, 0 of 5",
    phi: false,
    clinical_claims: false,
    level4_writes: false,
    rtl_generated: false,
    performance_theorem: false,
    new_architectural_levels: 0,
    framing: "This is a proposed architecture, not an established performance theorem.",
    fresh_seeds: [...FRESH_SEEDS],
    reserved_seed_rule: "A fresh seed is rejected when it is 9 or 13, when it appears as a seed field in any earlier capability fixture, or when its decimal digits occur anywhere under fixtures, scripts, src, or hw outside this pre-registration, its result fixture, its schedule module, and the workbench copy that quotes the recorded run. The check script reads every earlier fixture and asserts disjointness; earlier seeds are not copied into this file.",
    decisions: [...DECISIONS],
    arms: {
      primary: [
        { id: "flat", rule: "The V0.8 flat 16-cell reference driver, unchanged. No memory." },
        { id: "hierarchical-v0.8", rule: "The V0.8 Level2Supercluster over four V0.7 Level1Cluster units, unchanged. No memory." },
        { id: "hierarchical-v0.9", rule: "V0.9 units: commit in place, bounded verified `.self()` reuse in each Level 1 child, and Level 2 autonomy." },
      ],
      ablations: [
        { id: "reduction-only", config: ARM_CONFIGS["reduction-only"] },
        { id: "memory-only", config: ARM_CONFIGS["memory-only"] },
        { id: "no-autonomy", config: ARM_CONFIGS["no-autonomy"] },
        { id: "v0.8-parity", config: ARM_CONFIGS["v0.8-parity"] },
      ],
    },
    commit_in_place_rule: COMMIT_IN_PLACE_RULE,
    control_rule: CONTROL_RULE,
    memory: {
      capacity_per_child: MEMORY_CAPACITY,
      child_slots: CHILD_COUNT,
      condition_key: [...CONDITION_KEY],
      generation: CURRENT_GENERATION,
      lookup_ops: LOOKUP_OPS,
      verify_ops: VERIFY_OPS,
      write_ops: WRITE_OPS,
      capacity_rule: CAPACITY_RULE,
      entry_rule: ENTRY_RULE,
      reuse_rule: REUSE_RULE,
      soundness_rule: SOUNDNESS_RULE,
    },
    autonomy: {
      warmup_epochs: WARMUP_EPOCHS,
      threshold: `${THRESHOLD_NUMERATOR}/${THRESHOLD_DENOMINATOR}`,
      reprobe_after_epochs: REPROBE_AFTER_EPOCHS,
      rule: AUTONOMY_RULE,
      update: "S_{t+1} = F(S_t, A_t, E_t)",
    },
    primary_rule: PRIMARY_RULE,
    correctness_rule: CORRECTNESS_RULE,
    total_ops_rule: TOTAL_OPS_RULE,
    ablation_rule: ABLATION_RULE,
    flat_memory_note: FLAT_MEMORY_NOTE,
    secondary_reporting: [
      "ablation: reduction-only, memory-only, no-autonomy",
      "whether reduction-only beats flat, stated plainly",
      "overhead reduction achieved against V0.8 (coordination overhead over flat, before and after)",
      "reuse rate: verified hits / eligible lookups, and live and probe rejections",
      "per-scale costs for levels 0, 1, and 2",
      "per-workload results including the no-repeat workload",
      "epoch curve: operations per verified outcome per epoch on every arm",
      "economic proxy, labeled proxy, not market price",
    ],
    workload_grid: WORKLOADS.map((workload) => ({
      id: workload.id,
      kind: workload.kind,
      profile: workload.profile,
      hot_seeds: [...workload.hotSeeds],
      hot_uniques: [...workload.hotUniques],
      cold_seeds: [...workload.coldSeeds],
      hot_per_epoch: workload.hotPerEpoch,
      cold_per_epoch: workload.coldPerEpoch,
      factor: workload.factor,
    })),
    epochs: EPOCHS,
    tasks_per_epoch: TASKS_PER_EPOCH,
    scp_stub: { label: SCP_STUB_LABEL, kind: SCP_STUB_KIND, is_rtl_hardware: false, wired_to_production: false, called: false },
    economic_proxy: { label: PROXY_PRICE_LABEL, softwareOpUnitCost: SOFTWARE_OP_UNIT_COST, memoryOpUnitCost: MEMORY_OP_UNIT_COST },
    schedule: scheduleRecord(schedule),
    schedule_sha256: sha256Text(stableJson(full)),
    replay: { command: V09_REPLAY_COMMAND, check: V09_CHECK_COMMAND },
  };
}

export function sealVirtualSiliconV09Preregistration(): { readonly text: string; readonly hash: string; readonly fileSha256: string } {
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
  const closed = assertVertexClosedForm();
  const v08Isolation = assertSealRejectsPrivateRead();
  const v09Isolation = assertV09SealRejectsPrivateRead();
  const routing = assertUndeclaredRouteRejected();
  if (routing.acceptCalls !== 0) throw new Error("an undeclared route called accept");
  if (INTER_CLUSTER_BONDS.length !== 6) throw new Error("bond table drifted");
  return { closedFormCases: closed.cases, v08IsolationAttempts: v08Isolation.attempts, v09IsolationAttempts: v09Isolation.attempts, undeclaredRejected: routing.rejected };
}

function measure() {
  assertSealed();
  const contracts = assertContracts();
  const schedule = buildVirtualSiliconV09Tasks();
  return { contracts, workloads: WORKLOADS.map((workload) => workloadRecord(workload.id, schedule[workload.id])), frozen: frozenHashes() };
}

function verdictFor(passed: boolean, finite: boolean): Verdict {
  if (!finite) return "INSUFFICIENT_EVIDENCE";
  return passed ? "MET" : "NOT MET";
}

export function buildVirtualSiliconV09Fixture() {
  const prereg = sealVirtualSiliconV09Preregistration();
  const first = measure();
  const second = measure();
  const repeatHash = sha256Text(stableJson(first));
  const repeatMatch = repeatHash === sha256Text(stableJson(second));
  const workloads = first.workloads;
  const aggregate = Object.fromEntries(ALL_ARMS.map((arm) => [arm, pooled(workloads, arm)])) as Record<ArmId, ReturnType<typeof pooled>>;
  const flat = aggregate.flat;
  const v08 = aggregate["hierarchical-v0.8"];
  const v09 = aggregate["hierarchical-v0.9"];
  const beatsFlat = strictlyBetter(v09.totalOps, v09.verifiedOutcomes, flat.totalOps, flat.verifiedOutcomes);
  const beatsV08 = strictlyBetter(v09.totalOps, v09.verifiedOutcomes, v08.totalOps, v08.verifiedOutcomes);
  const primaryArms = [flat, v08, v09];
  const allArms = ALL_ARMS.map((arm) => aggregate[arm]);
  const correct = allArms.every((arm) => arm.bitExact && arm.allVerified);
  const probesRejected = allArms.every((arm) => arm.v0ProbesRejected && arm.memoryProbesRejected === arm.memoryProbesAdversarial && arm.controlProbePassed)
    && v09.memoryProbesAdversarial === 5 * WORKLOADS.length;
  const accounted = allArms.every((arm) => arm.channelsSumToTotal);
  const parity = workloads.every((workload) => workload.parity.exact) && aggregate["v0.8-parity"].totalOps === v08.totalOps;
  const reuseGated = workloads.every((workload) => armOf(workload, "hierarchical-v0.9").memoryProbeCases.every((item) => item.passed));
  const finite = beatsFlat.finite && beatsV08.finite && repeatMatch && primaryArms.every((arm) => arm.verifiedOutcomes > 0);
  const passed = finite && beatsFlat.passed && beatsV08.passed && correct && probesRejected && accounted && reuseGated && parity;
  const verdict = verdictFor(passed, finite);

  const reduction = aggregate["reduction-only"];
  const overheadV08 = v08.totalOps - flat.totalOps;
  const overheadReduced = reduction.totalOps - flat.totalOps;
  const overheadRemoved = overheadV08 - overheadReduced;
  const reductionBeatsFlat = strictlyBetter(reduction.totalOps, reduction.verifiedOutcomes, flat.totalOps, flat.verifiedOutcomes);
  const perWorkload = workloads.map((workload) => {
    const f = armOf(workload, "flat");
    const h8 = armOf(workload, "hierarchical-v0.8");
    const h9 = armOf(workload, "hierarchical-v0.9");
    const vsFlat = strictlyBetter(h9.totalOps, h9.verifiedOutcomes, f.totalOps, f.verifiedOutcomes);
    const vsV08 = strictlyBetter(h9.totalOps, h9.verifiedOutcomes, h8.totalOps, h8.verifiedOutcomes);
    return {
      id: workload.id,
      kind: workload.kind,
      flatPer: f.opsPerVerifiedOutcome,
      v08Per: h8.opsPerVerifiedOutcome,
      v09Per: h9.opsPerVerifiedOutcome,
      reductionOnlyPer: armOf(workload, "reduction-only").opsPerVerifiedOutcome,
      memoryOnlyPer: armOf(workload, "memory-only").opsPerVerifiedOutcome,
      noAutonomyPer: armOf(workload, "no-autonomy").opsPerVerifiedOutcome,
      v09BeatsFlat: vsFlat.passed,
      v09BeatsFlatTest: vsFlat.test,
      v09BeatsV08: vsV08.passed,
      v09BeatsV08Test: vsV08.test,
      reuseRate: h9.memory ? h9.memory.reuseRateFraction : null,
    };
  });
  const noRepeat = workloads.find((workload) => workload.kind === "no-repeat");
  const noRepeatWorse = noRepeat !== undefined && (() => {
    const f = armOf(noRepeat, "flat");
    const h9 = armOf(noRepeat, "hierarchical-v0.9");
    const opsWorse = h9.totalOps * f.verifiedOutcomes > f.totalOps * h9.verifiedOutcomes;
    const fp = f.proxy.estimatedCostPerVerifiedOutcome;
    const hp = h9.proxy.estimatedCostPerVerifiedOutcome;
    return opsWorse && fp !== null && hp !== null && hp > fp;
  })();
  const flatProxy = flat.proxy.estimatedCostPerVerifiedOutcome;
  const v09Proxy = v09.proxy.estimatedCostPerVerifiedOutcome;
  const v08Proxy = v08.proxy.estimatedCostPerVerifiedOutcome;
  const body = {
    format: "virtual-silicon-v0.9",
    milestone: "V0.9",
    title: "Adaptive multiscale execution",
    status: V09_STATUS,
    software_simulation_only: true,
    physical_chip_claim: false,
    physical_fpga: false,
    physical_asic: false,
    rtl_generated: false,
    phi: false,
    clinical_claims: false,
    power: "needs real board",
    acquisition_gate: { line: "LOCKED, 0 of 5", met: 0, of: 5 },
    level4_writes: false,
    performance_theorem: false,
    new_architectural_levels: 0,
    framing: "This is a proposed architecture, not an established performance theorem.",
    roadmap: [
      { code: "V0.9", name: "Adaptive multiscale execution", mark: "CURRENT" },
      { code: "V1.0", name: "Recursive verified memory", mark: "PROPOSED" },
      { code: "V1.1", name: "Hardware correspondence", mark: "PROPOSED" },
    ],
    preregistrationHash: prereg.hash,
    preregistration_file_sha256: prereg.fileSha256,
    fresh_seeds: [...FRESH_SEEDS],
    decisions: [...DECISIONS],
    configuration: { barrier_node: false, skip_and_recovery: false, edge_nodes: false, epochs: EPOCHS, tasks_per_epoch: TASKS_PER_EPOCH, children: CHILD_COUNT, cells: CELL_COUNT },
    scp_stub: { label: SCP_STUB_LABEL, kind: SCP_STUB_KIND, is_rtl_hardware: false, wired_to_production: false, called: false, ops: 0 },
    rules: {
      commit_in_place: COMMIT_IN_PLACE_RULE,
      control: CONTROL_RULE,
      capacity: CAPACITY_RULE,
      entry: ENTRY_RULE,
      reuse: REUSE_RULE,
      soundness: SOUNDNESS_RULE,
      autonomy: AUTONOMY_RULE,
      primary: PRIMARY_RULE,
      correctness: CORRECTNESS_RULE,
      total_ops: TOTAL_OPS_RULE,
      ablation: ABLATION_RULE,
      flat_memory_note: FLAT_MEMORY_NOTE,
    },
    contracts: first.contracts,
    repeatability: { runs: 2, hash: repeatHash, match: repeatMatch },
    frozen_files: first.frozen,
    workloads,
    aggregate,
    primary: {
      beats_flat: beatsFlat.passed,
      beats_flat_test: beatsFlat.test,
      beats_v08: beatsV08.passed,
      beats_v08_test: beatsV08.test,
      bit_exact: correct,
      probes_rejected: probesRejected,
      accounted,
      reuse_gated: reuseGated,
      v08_parity: parity,
    },
    secondary: {
      overhead_reduction: {
        mechanism: "commit in place",
        v08_overhead_over_flat_ops: overheadV08,
        v09_reduction_only_overhead_over_flat_ops: overheadReduced,
        overhead_ops_removed: overheadRemoved,
        overhead_removed_fraction: overheadV08 > 0 ? round12(overheadRemoved / overheadV08) : null,
        overhead_removed_per_task: v08.tasks > 0 ? round12(overheadRemoved / v08.tasks) : null,
        reduction_only_beats_flat: reductionBeatsFlat.passed,
        reduction_only_beats_flat_test: reductionBeatsFlat.test,
        statement: reductionBeatsFlat.passed
          ? "The overhead reduction alone beats flat on this run."
          : "The overhead reduction alone does not beat flat. Level 0 work is identical on every computed task, and the hierarchy still pays Level 1 and Level 2 feature crossings that flat does not.",
      },
      ablation: ABLATION_ARMS.map((arm) => ({
        id: arm,
        config: ARM_CONFIGS[arm],
        totalOps: aggregate[arm].totalOps,
        opsPerVerifiedOutcome: aggregate[arm].opsPerVerifiedOutcome,
        beats_flat: strictlyBetter(aggregate[arm].totalOps, aggregate[arm].verifiedOutcomes, flat.totalOps, flat.verifiedOutcomes).passed,
        beats_v08: strictlyBetter(aggregate[arm].totalOps, aggregate[arm].verifiedOutcomes, v08.totalOps, v08.verifiedOutcomes).passed,
      })),
      reuse: v09.reuse,
      memory_probe_rejections: { rejected: v09.memoryProbesRejected, adversarial: v09.memoryProbesAdversarial },
      per_workload: perWorkload,
      no_repeat: perWorkload.find((item) => item.kind === "no-repeat") ?? null,
      flat_memory_note: FLAT_MEMORY_NOTE,
    },
    commercialization: {
      label: PROXY_PRICE_LABEL,
      basis: "Measured counted software operations on this simulated workload mix, weighted with the frozen V0.3 proxy weights. Not a market price, not revenue, not a device speedup, and not a time measurement.",
      flat_cost_per_verified_outcome: flatProxy,
      v08_cost_per_verified_outcome: v08Proxy,
      v09_cost_per_verified_outcome: v09Proxy,
      v09_vs_flat_reduction_fraction: flatProxy !== null && v09Proxy !== null ? round12((flatProxy - v09Proxy) / flatProxy) : null,
      v09_vs_v08_reduction_fraction: v08Proxy !== null && v09Proxy !== null ? round12((v08Proxy - v09Proxy) / v08Proxy) : null,
      per_workload: workloads.map((workload) => ({
        id: workload.id,
        flat: armOf(workload, "flat").proxy.estimatedCostPerVerifiedOutcome,
        v08: armOf(workload, "hierarchical-v0.8").proxy.estimatedCostPerVerifiedOutcome,
        v09: armOf(workload, "hierarchical-v0.9").proxy.estimatedCostPerVerifiedOutcome,
      })),
      ops_per_verified_outcome: { flat: flat.opsPerVerifiedOutcome, v08: v08.opsPerVerifiedOutcome, v09: v09.opsPerVerifiedOutcome },
      ops_v09_vs_flat_reduction_fraction: flat.opsPerVerifiedOutcome !== null && v09.opsPerVerifiedOutcome !== null
        ? round12((flat.opsPerVerifiedOutcome - v09.opsPerVerifiedOutcome) / flat.opsPerVerifiedOutcome)
        : null,
      ops_v09_vs_v08_reduction_fraction: v08.opsPerVerifiedOutcome !== null && v09.opsPerVerifiedOutcome !== null
        ? round12((v08.opsPerVerifiedOutcome - v09.opsPerVerifiedOutcome) / v08.opsPerVerifiedOutcome)
        : null,
      proxy_lower_than_flat: flatProxy !== null && v09Proxy !== null && v09Proxy < flatProxy,
      customer_benefit: [
        flat.opsPerVerifiedOutcome !== null && v09.opsPerVerifiedOutcome !== null && v09.opsPerVerifiedOutcome < flat.opsPerVerifiedOutcome
          ? "Counted operations per verified outcome are lower than flat on the pooled workload mix."
          : "Counted operations per verified outcome are not lower than flat on the pooled workload mix.",
        flatProxy !== null && v09Proxy !== null && v09Proxy < flatProxy
          ? "Under the frozen economic proxy the cost per verified outcome is also lower than flat."
          : "Under the frozen economic proxy the cost per verified outcome is higher than flat, because the proxy weights every memory operation at 2 and V0.9 counts each witness-chain verification, record write, and lookup as a memory operation. On this proxy V0.9 shows no customer saving.",
        noRepeatWorse
          ? "The no-repeat workload costs more than flat on both measures. No live customer billing is claimed."
          : "See the no-repeat row for the workload where reuse cannot help. No live customer billing is claimed.",
      ].join(" "),
    },
    verdict,
    question: {
      id: "Q1",
      prompt: "Does hierarchical V0.9 deliver strictly fewer operations per verified outcome than both flat and hierarchical V0.8, bit-exact, with every probe rejected and every cost counted?",
      verdict,
    },
    replay: { command: V09_REPLAY_COMMAND, check: V09_CHECK_COMMAND },
    hash_note: "fixture_sha256 is the SHA-256 of the canonical JSON body with that field removed. preregistrationHash was sealed before any arm ran.",
  };
  const sealed = seal(body, "fixture_sha256");
  return {
    text: sealed.text,
    hash: sealed.hash,
    fileSha256: sha256Text(sealed.text),
    preregText: prereg.text,
    preregHash: prereg.hash,
    preregFileSha256: prereg.fileSha256,
  };
}
