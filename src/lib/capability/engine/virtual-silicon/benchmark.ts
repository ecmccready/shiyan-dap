/**
 * Virtual Silicon V0 four-configuration benchmark.
 * The preregistration hash is sealed before any configuration runs.
 * Software operation counts only. No physical board, no RTL 4D-SCP, no Level 4 writes.
 */
import {
  BARRIER_DECLARED,
  admitModulation,
  demonstrateBarrierNode,
  readOnlySystemIdentity,
  runContractingBarrier,
} from "../barrier-node";
import { seal, sha256Text, stableJson } from "../hash";
import { declaredCellCosts, geometrySummary, step, type VertexState } from "./cell";
import {
  BITEXACT_VERIFY_OPS,
  CausalVerifiedMemory,
  HIT_VERIFY_OPS,
  PROBE_VERIFY_OPS,
  RETRIEVE_OPS,
  STORE_OPS,
  countBitExact,
  rejectUnverifiedProbe,
} from "./memory";
import {
  SCP_STUB_ENCODED_INTEGERS,
  SCP_STUB_KIND,
  SCP_STUB_LABEL,
  SCP_STUB_OPS,
  SCP_STUB_RAW_INTEGERS,
  scpStubRoundTrip,
} from "./scp-stub";
import {
  FRESH_SEEDS,
  STREAM_PASSES,
  UNIQUES_PER_SEED,
  buildVirtualSiliconTasks,
  type VirtualSiliconTask,
} from "./suite";

export const V0_FIXTURE_PATH = "fixtures/capability/virtual-silicon-v0.json";
export const V0_PREREG_PATH = "fixtures/capability/virtual-silicon-v0-prereg.json";
export const V0_REPLAY_COMMAND = "npm run virtual-silicon:v0-benchmark";
export const V0_CHECK_COMMAND = "npm run check:virtual-silicon-v0";
export const V0_STATUS = "IMPLEMENTED — SOFTWARE SIMULATION";

export const LEVERAGE_FORMULA =
  "leverageVsBaseline = (verifiedOutcomes_cfg / totalOps_cfg) / (verifiedOutcomes_baseline / totalOps_baseline)";

export const TOTAL_OPS_RULE =
  "totalOps = computeOps + communicationOps + memoryStore + memoryRetrieve + memoryVerify + barrierLoopOps + scpStubOps. edgeMessages is the count of undirected edge exchanges. communicationOps counts the add and the mask inside each exchange. edgeMessages is not added again.";

export const AVOIDED_RULE =
  "computationsAvoided counts skipped vertex updates, face updates, and the outcome fold of those updates. It equals the full computeOps of one cell evaluation on a verified reuse hit, and 0 otherwise. Skipped edge traffic is reported as fewer edgeMessages and communicationOps. It is not added into computationsAvoided. A hit is bit-exact with Baseline when the stored state and outcome match the Baseline state and outcome.";

export const MEMORY_RULE_V0 =
  "Every configuration rejects an unverified probe before the cell runs and retrieves a future probe signature that is never stored. Both must fail closed. BarrierNode configurations may read only a verified record whose source task index is strictly less than the current task. A record is written only after the task matches Baseline bit-exactly and the unverified probe was rejected. Baseline and the 4D-SCP stub configuration do not store and do not reuse.";

export const SCP_STUB_RULE =
  "When the 4D-SCP stub is enabled, the four vertex integers are passed through the labeled delta placeholder and checked bit-exactly. The stub does not skip vertex or face updates. The encoded form is one header plus the base and three deltas, which is more integers than the raw state. No byte, energy, or bandwidth saving is claimed. This placeholder is not the RTL 4D-SCP hardware and it is not wired to a production route.";

const CONFIG_LIST = [
  {
    id: "baseline",
    label: "Baseline",
    barrier: false,
    scpStub: false,
    detail: "Full tetrahedral cell compute on every task. No BarrierNode reuse. No 4D-SCP stub.",
  },
  {
    id: "barrier",
    label: "BarrierNode only",
    barrier: true,
    scpStub: false,
    detail: "Tetrahedral cell plus BarrierNode v1 causal verified reuse. No 4D-SCP stub.",
  },
  {
    id: "scp-stub",
    label: "4D-SCP stub only",
    barrier: false,
    scpStub: true,
    detail: "Tetrahedral cell plus the explicitly labeled bit-exact 4D-SCP stub. No BarrierNode.",
  },
  {
    id: "integrated",
    label: "Integrated",
    barrier: true,
    scpStub: true,
    detail: "Tetrahedral cell plus BarrierNode v1 and the explicitly labeled bit-exact 4D-SCP stub.",
  },
] as const;

export type ConfigId = (typeof CONFIG_LIST)[number]["id"];

export function round6(value: number): number {
  if (!Number.isFinite(value)) throw new Error("ratio must be finite");
  return Math.round(value * 1e6) / 1e6;
}

export function round12(value: number): number {
  if (!Number.isFinite(value)) throw new Error("ratio must be finite");
  return Math.round(value * 1e12) / 1e12;
}

type TaskRow = {
  readonly taskId: string;
  readonly taskIndex: number;
  readonly pass: number;
  readonly seed: number;
  readonly unique: number;
  readonly signature: string;
  readonly reused: boolean;
  readonly stored: boolean;
  readonly probeRejected: boolean;
  readonly futureProbeMiss: boolean;
  readonly newestVisibleTaskIndex: number;
  readonly bitExact: boolean;
  readonly outcome: number;
  readonly state: VertexState;
  readonly computeOps: number;
  readonly edgeMessages: number;
  readonly communicationOps: number;
  readonly memoryStore: number;
  readonly memoryRetrieve: number;
  readonly memoryVerify: number;
  readonly barrierLoopOps: number;
  readonly scpStubOps: number;
  readonly computationsAvoided: number;
  readonly totalOps: number;
  readonly candidateX: number | null;
  readonly barrierIterations: number;
  readonly barrierConverged: boolean;
  readonly barrierAdmit: boolean;
};

type Reference = { readonly state: VertexState; readonly outcome: number };

function totalOf(row: {
  computeOps: number;
  communicationOps: number;
  memoryStore: number;
  memoryRetrieve: number;
  memoryVerify: number;
  barrierLoopOps: number;
  scpStubOps: number;
}): number {
  return row.computeOps + row.communicationOps + row.memoryStore + row.memoryRetrieve + row.memoryVerify + row.barrierLoopOps + row.scpStubOps;
}

function runConfiguration(
  tasks: readonly VirtualSiliconTask[],
  config: (typeof CONFIG_LIST)[number],
  baseline: readonly Reference[] | null,
): { readonly rows: TaskRow[]; readonly references: Reference[] } {
  const memory = new CausalVerifiedMemory();
  const costs = declaredCellCosts();
  const rows: TaskRow[] = [];
  const references: Reference[] = [];
  for (const task of tasks) {
    const newestVisibleTaskIndex = memory.newestTaskIndex();
    if (newestVisibleTaskIndex >= task.taskIndex) {
      throw new Error(`${config.id} ${task.taskId} can see a future record`);
    }
    const future = memory.retrieve(task.futureProbe);
    if (future.record !== null || future.operations !== RETRIEVE_OPS) {
      throw new Error(`${config.id} ${task.taskId} failed the future-probe miss`);
    }
    const probe = rejectUnverifiedProbe({ verifiedSuccess: false, probeRejected: false });
    const refused = memory.store({
      features: task.features,
      state: [0, 0, 0, 0],
      outcome: -1,
      taskIndex: task.taskIndex,
      verifiedSuccess: false,
      probeRejected: false,
    });
    if (!probe.rejected || probe.operations !== PROBE_VERIFY_OPS || refused.stored || refused.reason !== "unverified" || refused.operations !== 0) {
      throw new Error(`${config.id} ${task.taskId} accepted an unverified probe`);
    }
    if (memory.newestTaskIndex() !== newestVisibleTaskIndex) {
      throw new Error(`${config.id} ${task.taskId} wrote a record while rejecting a probe`);
    }

    let barrierLoopOps = 0;
    let candidateX: number | null = null;
    let barrierIterations = 0;
    let barrierConverged = false;
    let barrierAdmit = false;
    if (config.barrier) {
      const trace = runContractingBarrier();
      const admission = admitModulation(trace);
      barrierLoopOps = trace.loopOps + admission.operations;
      if (barrierLoopOps !== BARRIER_DECLARED.expectedBarrierLoopOpsPerTask || trace.x !== 0 || trace.iterations !== BARRIER_DECLARED.expectedContractions || trace.converged !== true || admission.admit !== true) {
        throw new Error(`${config.id} ${task.taskId} left the BarrierNode v1 orbit`);
      }
      candidateX = trace.x;
      barrierIterations = trace.iterations;
      barrierConverged = trace.converged;
      barrierAdmit = admission.admit;
    }

    let memoryRetrieve = future.operations;
    let memoryVerify = probe.operations;
    let memoryStore = 0;
    let computeOps = 0;
    let edgeMessages = 0;
    let communicationOps = 0;
    let computationsAvoided = 0;
    let scpStubOps = 0;
    let reused = false;
    let stored = false;
    let state: VertexState;
    let outcome: number;

    const looked = config.barrier ? memory.retrieve(task.features) : null;
    if (looked) {
      memoryRetrieve += looked.operations;
      if (looked.operations !== RETRIEVE_OPS) throw new Error("signature retrieve cost drifted");
    }
    if (config.barrier && barrierAdmit && looked?.record) {
      const accepted = memory.verifyHit(looked.record, task.features, task.taskIndex);
      memoryVerify += accepted.operations;
      if (!accepted.match || accepted.operations !== HIT_VERIFY_OPS) {
        throw new Error(`${config.id} ${task.taskId} accepted a record that failed the hit check`);
      }
      state = looked.record.state;
      outcome = looked.record.outcome;
      reused = true;
      computationsAvoided = costs.computeOps;
    } else {
      const evaluated = step(task.features);
      state = evaluated.state;
      outcome = evaluated.outcome;
      computeOps = evaluated.computeOps;
      edgeMessages = evaluated.edgeMessages;
      communicationOps = evaluated.communicationOps;
      if (computeOps !== costs.computeOps || edgeMessages !== costs.edgeMessages || communicationOps !== costs.communicationOps) {
        throw new Error("full evaluation cost drifted");
      }
    }

    if (config.scpStub) {
      const stub = scpStubRoundTrip(state);
      scpStubOps = stub.ops;
      if (stub.ops !== SCP_STUB_OPS || stub.decoded.some((value, index) => value !== state[index])) {
        throw new Error(`${config.id} ${task.taskId} 4D-SCP stub round trip failed`);
      }
    }

    const reference = baseline === null ? { state, outcome } : baseline[task.taskIndex];
    if (!reference) throw new Error("missing Baseline reference");
    const exact = countBitExact({ state, outcome }, reference);
    memoryVerify += exact.operations;
    if (!exact.match || exact.operations !== BITEXACT_VERIFY_OPS) {
      throw new Error(`${config.id} ${task.taskId} is not bit-exact with Baseline`);
    }
    references.push({ state: [state[0], state[1], state[2], state[3]], outcome });

    if (config.barrier && barrierAdmit && !reused) {
      const wrote = memory.store({
        features: task.features,
        state,
        outcome,
        taskIndex: task.taskIndex,
        verifiedSuccess: true,
        probeRejected: true,
      });
      memoryStore += wrote.operations;
      stored = wrote.stored;
      if (!wrote.stored || wrote.reason !== "stored" || wrote.operations !== STORE_OPS) {
        throw new Error(`${config.id} ${task.taskId} did not store a verified miss`);
      }
    }

    const row: TaskRow = {
      taskId: task.taskId,
      taskIndex: task.taskIndex,
      pass: task.pass,
      seed: task.seed,
      unique: task.unique,
      signature: task.signature,
      reused,
      stored,
      probeRejected: true,
      futureProbeMiss: true,
      newestVisibleTaskIndex,
      bitExact: true,
      outcome,
      state,
      computeOps,
      edgeMessages,
      communicationOps,
      memoryStore,
      memoryRetrieve,
      memoryVerify,
      barrierLoopOps,
      scpStubOps,
      computationsAvoided,
      totalOps: 0,
      candidateX,
      barrierIterations,
      barrierConverged,
      barrierAdmit,
    };
    const totalOps = totalOf(row);
    rows.push({ ...row, totalOps });
  }
  return { rows, references };
}

function sum(rows: readonly TaskRow[], key: keyof TaskRow): number {
  return rows.reduce((total, row) => total + Number(row[key]), 0);
}

export function configurationReport(rows: readonly TaskRow[], config: (typeof CONFIG_LIST)[number], baselineOps: number, baselineVerified: number) {
  const totalOps = sum(rows, "totalOps");
  const computeOps = sum(rows, "computeOps");
  const communicationOps = sum(rows, "communicationOps");
  const edgeMessages = sum(rows, "edgeMessages");
  const memoryStore = sum(rows, "memoryStore");
  const memoryRetrieve = sum(rows, "memoryRetrieve");
  const memoryVerify = sum(rows, "memoryVerify");
  const memoryOps = memoryStore + memoryRetrieve + memoryVerify;
  const barrierLoopOps = sum(rows, "barrierLoopOps");
  const scpStubOps = sum(rows, "scpStubOps");
  const computationsAvoided = sum(rows, "computationsAvoided");
  const parts = computeOps + communicationOps + memoryOps + barrierLoopOps + scpStubOps;
  if (parts !== totalOps) throw new Error(`${config.id} totalOps is not the sum of the counted channels`);
  const verifiedOutcomes = rows.filter((row) => row.bitExact && row.probeRejected).length;
  const probesRejected = rows.filter((row) => row.probeRejected).length;
  const bitExactMatches = rows.filter((row) => row.bitExact).length;
  if (verifiedOutcomes !== rows.length || probesRejected !== rows.length || bitExactMatches !== rows.length) {
    throw new Error(`${config.id} lost a verified outcome or accepted a probe`);
  }
  if (baselineOps <= 0 || baselineVerified <= 0 || totalOps <= 0) throw new Error("leverage inputs must be positive");
  const leverage = (verifiedOutcomes / totalOps) / (baselineVerified / baselineOps);
  return {
    id: config.id,
    label: config.label,
    detail: config.detail,
    barrier: config.barrier,
    scpStub: config.scpStub,
    scpStubLabel: config.scpStub ? SCP_STUB_LABEL : null,
    totalOps,
    computeOps,
    edgeMessages,
    communicationOps,
    memoryOps,
    memoryUsageOps: { store: memoryStore, retrieve: memoryRetrieve, verify: memoryVerify },
    barrierLoopOps,
    scpStubOps,
    computationsAvoided,
    communicationOverhead: {
      edgeMessages,
      communicationOps,
      percentOfTotal: round6((communicationOps / totalOps) * 100),
    },
    correctness: {
      verifiedOutcomes,
      totalTasks: rows.length,
      verifiedRatio: `${verifiedOutcomes}/${rows.length}`,
      bitExactMatches,
      bitExactMatchRate: bitExactMatches / rows.length,
      probesRejected,
      probeRejectionRate: probesRejected / rows.length,
    },
    opsPerVerifiedOutcome: round12(totalOps / verifiedOutcomes),
    leverageVsBaseline: round12(leverage),
    reused: rows.filter((row) => row.reused).length,
    stored: rows.filter((row) => row.stored).length,
    rows,
  };
}

export function preregistrationBody(tasks: readonly VirtualSiliconTask[]) {
  const costs = declaredCellCosts();
  const geometry = geometrySummary();
  return {
    format: "virtual-silicon-v0-preregistration",
    milestone: "V0",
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
    cluster_simulated: false,
    performance_theorem: false,
    framing: "This is a proposed architecture, not an established performance theorem.",
    fresh_seeds: [...FRESH_SEEDS],
    reserved_seed_rule: "A fresh seed is rejected when it occurs anywhere under fixtures/ or scripts/ outside this pre-registration and its result fixture, or when it is one of the seeds already used by an earlier experiment. Those earlier integers are not copied into this document.",
    stream_passes: STREAM_PASSES,
    uniques_per_seed: UNIQUES_PER_SEED,
    geometry,
    cell: {
      modulus: 65536,
      vertex_steps: 8,
      face_steps: 4,
      state: "S_i is four integers produced by this task. It is not a running accumulator across tasks.",
      costs: costs,
    },
    cost_rules: {
      total_ops: TOTAL_OPS_RULE,
      computations_avoided: AVOIDED_RULE,
      memory: MEMORY_RULE_V0,
      scp_stub: SCP_STUB_RULE,
      leverage: LEVERAGE_FORMULA,
      barrier_loop_ops_per_enabled_task: BARRIER_DECLARED.expectedBarrierLoopOpsPerTask,
      probe_verify_ops: PROBE_VERIFY_OPS,
      retrieve_ops: RETRIEVE_OPS,
      hit_verify_ops: HIT_VERIFY_OPS,
      store_ops: STORE_OPS,
      bitexact_verify_ops: BITEXACT_VERIFY_OPS,
      scp_stub_ops_per_enabled_task: SCP_STUB_OPS,
    },
    scp_stub: {
      label: SCP_STUB_LABEL,
      kind: SCP_STUB_KIND,
      is_rtl_hardware: false,
      wired_to_production: false,
      compression_bytes_claimed: false,
      encoded_integers: SCP_STUB_ENCODED_INTEGERS,
      raw_integers: SCP_STUB_RAW_INTEGERS,
    },
    configurations: CONFIG_LIST.map((config) => ({
      id: config.id,
      label: config.label,
      barrier: config.barrier,
      scpStub: config.scpStub,
      detail: config.detail,
    })),
    tasks: tasks.map((task) => ({
      taskId: task.taskId,
      taskIndex: task.taskIndex,
      pass: task.pass,
      seed: task.seed,
      unique: task.unique,
      features: [...task.features],
      signature: task.signature,
      futureProbe: [...task.futureProbe],
    })),
  };
}

export function buildVirtualSiliconV0Fixture(): {
  text: string;
  hash: string;
  fileSha256: string;
  preregText: string;
  preregHash: string;
  preregFileSha256: string;
} {
  const tasks = buildVirtualSiliconTasks();
  const preregSource = preregistrationBody(tasks);
  const prereg = seal(preregSource, "preregistrationHash");
  if (sha256Text(stableJson(preregSource)) !== prereg.hash) throw new Error("preregistration hash drifted before the run");
  if (prereg.text.includes("\"totalOps\"") || prereg.text.includes("\"leverageVsBaseline\"")) {
    throw new Error("preregistration contains a measured result field");
  }
  const demonstration = demonstrateBarrierNode();
  if (Object.values(demonstration).some((value) => value !== true)) {
    throw new Error("BarrierNode v1 contract demonstration failed");
  }
  const identity = readOnlySystemIdentity();
  const baselineRun = runConfiguration(tasks, CONFIG_LIST[0], null);
  const barrierRun = runConfiguration(tasks, CONFIG_LIST[1], baselineRun.references);
  const stubRun = runConfiguration(tasks, CONFIG_LIST[2], baselineRun.references);
  const integratedRun = runConfiguration(tasks, CONFIG_LIST[3], baselineRun.references);
  const baselineVerified = baselineRun.rows.length;
  const baselineOps = baselineRun.rows.reduce((total, row) => total + row.totalOps, 0);
  const reports = [
    configurationReport(baselineRun.rows, CONFIG_LIST[0], baselineOps, baselineVerified),
    configurationReport(barrierRun.rows, CONFIG_LIST[1], baselineOps, baselineVerified),
    configurationReport(stubRun.rows, CONFIG_LIST[2], baselineOps, baselineVerified),
    configurationReport(integratedRun.rows, CONFIG_LIST[3], baselineOps, baselineVerified),
  ];
  const costs = declaredCellCosts();
  const cold = FRESH_SEEDS.length * UNIQUES_PER_SEED;
  const repeats = tasks.length - cold;
  for (const report of reports) {
    if (report.correctness.probesRejected !== tasks.length) throw new Error(`${report.id} probe rejection is not 100%`);
    if (report.correctness.bitExactMatchRate !== 1) throw new Error(`${report.id} is not bit-exact`);
    if (report.barrier) {
      if (report.reused !== repeats || report.stored !== cold) throw new Error(`${report.id} reuse counts drifted`);
      if (report.computationsAvoided !== repeats * costs.computeOps) throw new Error(`${report.id} avoided-computation count drifted`);
      if (report.barrierLoopOps !== tasks.length * BARRIER_DECLARED.expectedBarrierLoopOpsPerTask) {
        throw new Error(`${report.id} barrier loop total drifted`);
      }
    } else if (report.reused !== 0 || report.stored !== 0 || report.computationsAvoided !== 0 || report.barrierLoopOps !== 0) {
      throw new Error(`${report.id} recorded reuse or barrier cost while the barrier was off`);
    }
    const expectedStub = report.scpStub ? tasks.length * SCP_STUB_OPS : 0;
    if (report.scpStubOps !== expectedStub) throw new Error(`${report.id} stub op total drifted`);
    if (report.rows.some((row) => row.newestVisibleTaskIndex >= row.taskIndex || !row.futureProbeMiss || !row.probeRejected || !row.bitExact)) {
      throw new Error(`${report.id} broke the causal or correctness check`);
    }
  }
  if (reports[0]?.leverageVsBaseline !== 1) throw new Error("Baseline leverage versus itself must be 1");
  const body = {
    format: "virtual-silicon-v0",
    milestone: "V0",
    status: V0_STATUS,
    software_simulation_only: true,
    physical_fpga: false,
    physical_asic: false,
    power: "needs real board",
    acquisition_gate: { status: "LOCKED", met: 0, of: 5, line: "LOCKED, 0 of 5" },
    phi: false,
    clinical_claims: false,
    level4_writes: false,
    scp_wired_to_production: false,
    scp_is_rtl_hardware: false,
    cluster_simulated: false,
    performance_theorem: false,
    framing: "This is a proposed architecture, not an established performance theorem.",
    cell_geometry: geometrySummary(),
    preregistrationHash: prereg.hash,
    preregistration_file_sha256: sha256Text(prereg.text),
    preregistration_path: V0_PREREG_PATH,
    fresh_seeds: [...FRESH_SEEDS],
    suite: {
      seeds: [...FRESH_SEEDS],
      passes: STREAM_PASSES,
      uniques_per_seed: UNIQUES_PER_SEED,
      tasks: tasks.length,
      cold_tasks: cold,
      repeat_tasks: repeats,
    },
    leverage_formula: LEVERAGE_FORMULA,
    total_ops_rule: TOTAL_OPS_RULE,
    computations_avoided_rule: AVOIDED_RULE,
    scp_stub: {
      label: SCP_STUB_LABEL,
      kind: SCP_STUB_KIND,
      is_rtl_hardware: false,
      wired_to_production: false,
      compression_bytes_claimed: false,
      encoded_integers: SCP_STUB_ENCODED_INTEGERS,
      raw_integers: SCP_STUB_RAW_INTEGERS,
      ops_per_enabled_task: SCP_STUB_OPS,
    },
    configurations: reports.map((report) => {
      const { rows, ...summary } = report;
      void rows;
      return summary;
    }),
    rows: {
      baseline: reports[0]!.rows,
      barrier: reports[1]!.rows,
      "scp-stub": reports[2]!.rows,
      integrated: reports[3]!.rows,
    },
    system_model: identity,
    barrier_contract_demonstration: demonstration,
    replay: {
      command: V0_REPLAY_COMMAND,
      check: V0_CHECK_COMMAND,
      fixture: V0_FIXTURE_PATH,
      preregistration: V0_PREREG_PATH,
    },
    software_host_timing: { stored: false },
    hash_note: "fixture_sha256 is the SHA-256 of the canonical JSON body with that field removed. The file SHA-256 is the SHA-256 of the sealed file. preregistrationHash was sealed before the four configurations ran.",
  };
  const sealed = seal(body, "fixture_sha256");
  return {
    text: sealed.text,
    hash: sealed.hash,
    fileSha256: sha256Text(sealed.text),
    preregText: prereg.text,
    preregHash: prereg.hash,
    preregFileSha256: sha256Text(prereg.text),
  };
}
