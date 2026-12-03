/**
 * Virtual Silicon V0.1 coupling test.
 * The preregistration hash is sealed before Baseline, Arm B, Arm D, or Arm F runs.
 * Software operation counts only. No physical board, no RTL 4D-SCP, no Level 4 writes.
 * Arm F applies the labeled 4D-SCP stub only on newly computed tasks.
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
  buildVirtualSiliconV01Tasks,
  type VirtualSiliconV01Task,
} from "./suite-v01";

export const V01_FIXTURE_PATH = "fixtures/capability/virtual-silicon-v0.1.json";
export const V01_PREREG_PATH = "fixtures/capability/virtual-silicon-v0.1-prereg.json";
export const V01_REPLAY_COMMAND = "npm run virtual-silicon:v0.1-benchmark";
export const V01_CHECK_COMMAND = "npm run check:virtual-silicon-v0.1";
export const V01_STATUS = "RECORDED — SOFTWARE COUPLING TEST";

export const LEVERAGE_F_VS_B =
  "leverageFvsB = (verified_F / totalOps_F) / (verified_B / totalOps_B)";

export const LEVERAGE_F_VS_D =
  "leverageFvsD = (verified_F / totalOps_F) / (verified_D / totalOps_D)";

export const SUCCESS_CONDITION =
  "Arm F beats Arm B on ops per verified outcome (leverageFvsB > 1.0) with zero correctness regression (100% verified, 100% probes rejected, 100% bit-exact vs baseline) and every cost counted.";

export const VERDICT_RULE =
  "INSUFFICIENT_EVIDENCE when Baseline, Arm B, Arm D, or Arm F is missing, a verified-outcome count is not positive, a totalOps value is not positive, or a ratio is not finite. Otherwise leverageFvsB > 1.0 is evaluated on the counted integers as verified_F * totalOps_B > verified_B * totalOps_F. MET when that integer comparison is true and Baseline, Arm B, Arm D, and Arm F each verify every task, reject every unverified probe, and match Baseline bit-exactly. NOT MET otherwise. The displayed leverageFvsB and leverageFvsD are the ratios rounded to 12 decimal places. Rounding does not decide the verdict. leverageFvsD is a secondary diagnostic and does not decide the verdict.";

export const TOTAL_OPS_RULE =
  "totalOps = computeOps + communicationOps + memoryStoreOps + memoryRetrieveOps + memoryVerifyOps + barrierLoopOps + scpStubOps. edgeMessages is the count of undirected edge exchanges and is not added again.";

export const COUPLING_RULE =
  "Arm B never calls the 4D-SCP stub. Arm D calls the explicitly labeled 4D-SCP STUB on every task, including verified-memory hits and newly computed misses. Arm F calls that same stub only after a memory miss, on the state just computed by the cell, and never calls it when the state is reused from verified memory. The stub remains the V0 bit-exact delta placeholder. It does not replace the cell update, does not shrink edge messages, and does not change memory store, retrieve, or verify costs. Stub operations are added only on tasks where the stub runs.";

export const VERDICTS = ["MET", "NOT MET", "INSUFFICIENT_EVIDENCE"] as const;
export type Verdict = (typeof VERDICTS)[number];

const ARM_LIST = [
  {
    id: "baseline",
    arm: "baseline",
    label: "Baseline",
    barrier: false,
    scpStub: "off",
    detail: "Full tetrahedral cell compute on every task. No BarrierNode reuse. No 4D-SCP stub. Reference for the bit-exact check.",
  },
  {
    id: "B",
    arm: "B",
    label: "Arm B — BarrierNode only",
    barrier: true,
    scpStub: "off",
    detail: "BarrierNode causal verified-experience reuse. The 4D-SCP stub is never applied.",
  },
  {
    id: "D",
    arm: "D",
    label: "Arm D — Integrated",
    barrier: true,
    scpStub: "every-task",
    detail: "V0 integrated arm. The explicitly labeled 4D-SCP STUB is applied on every task, including verified-memory hits.",
  },
  {
    id: "F",
    arm: "F",
    label: "Arm F — Tight-coupled Integrated",
    barrier: true,
    scpStub: "newly-computed-only",
    detail: "The explicitly labeled 4D-SCP STUB is applied only to newly computed state (memory misses). It is never applied to state reused from verified memory (memory hits).",
  },
] as const;

export type ArmId = (typeof ARM_LIST)[number]["id"];
type ScpMode = (typeof ARM_LIST)[number]["scpStub"];

export function round12(value: number): number {
  if (!Number.isFinite(value)) throw new Error("ratio must be finite");
  return Math.round(value * 1e12) / 1e12;
}

export function round6(value: number): number {
  if (!Number.isFinite(value)) throw new Error("ratio must be finite");
  return Math.round(value * 1e6) / 1e6;
}

function stubApplies(mode: ScpMode, reused: boolean): boolean {
  if (mode === "off") return false;
  if (mode === "every-task") return true;
  return !reused;
}

type TaskRow = {
  readonly taskId: string;
  readonly taskIndex: number;
  readonly pass: number;
  readonly seed: number;
  readonly unique: number;
  readonly signature: string;
  readonly reused: boolean;
  readonly newlyComputed: boolean;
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
  readonly memoryStoreOps: number;
  readonly memoryRetrieveOps: number;
  readonly memoryVerifyOps: number;
  readonly barrierLoopOps: number;
  readonly scpStubOps: number;
  readonly scpStubApplied: boolean;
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
  memoryStoreOps: number;
  memoryRetrieveOps: number;
  memoryVerifyOps: number;
  barrierLoopOps: number;
  scpStubOps: number;
}): number {
  return row.computeOps
    + row.communicationOps
    + row.memoryStoreOps
    + row.memoryRetrieveOps
    + row.memoryVerifyOps
    + row.barrierLoopOps
    + row.scpStubOps;
}

function runArm(
  tasks: readonly VirtualSiliconV01Task[],
  arm: (typeof ARM_LIST)[number],
  baseline: readonly Reference[] | null,
): { readonly rows: TaskRow[]; readonly references: Reference[] } {
  const memory = new CausalVerifiedMemory();
  const costs = declaredCellCosts();
  const rows: TaskRow[] = [];
  const references: Reference[] = [];
  for (const task of tasks) {
    const newestVisibleTaskIndex = memory.newestTaskIndex();
    if (newestVisibleTaskIndex >= task.taskIndex) {
      throw new Error(`${arm.id} ${task.taskId} can see a future record`);
    }
    const future = memory.retrieve(task.futureProbe);
    if (future.record !== null || future.operations !== RETRIEVE_OPS) {
      throw new Error(`${arm.id} ${task.taskId} failed the future-probe miss`);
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
      throw new Error(`${arm.id} ${task.taskId} accepted an unverified probe`);
    }
    if (memory.newestTaskIndex() !== newestVisibleTaskIndex) {
      throw new Error(`${arm.id} ${task.taskId} wrote a record while rejecting a probe`);
    }

    let barrierLoopOps = 0;
    let candidateX: number | null = null;
    let barrierIterations = 0;
    let barrierConverged = false;
    let barrierAdmit = false;
    if (arm.barrier) {
      const trace = runContractingBarrier();
      const admission = admitModulation(trace);
      barrierLoopOps = trace.loopOps + admission.operations;
      if (
        barrierLoopOps !== BARRIER_DECLARED.expectedBarrierLoopOpsPerTask
        || trace.x !== 0
        || trace.iterations !== BARRIER_DECLARED.expectedContractions
        || trace.converged !== true
        || admission.admit !== true
      ) {
        throw new Error(`${arm.id} ${task.taskId} left the BarrierNode v1 orbit`);
      }
      candidateX = trace.x;
      barrierIterations = trace.iterations;
      barrierConverged = trace.converged;
      barrierAdmit = admission.admit;
    }

    let memoryRetrieveOps = future.operations;
    let memoryVerifyOps = probe.operations;
    let memoryStoreOps = 0;
    let computeOps = 0;
    let edgeMessages = 0;
    let communicationOps = 0;
    let computationsAvoided = 0;
    let scpStubOps = 0;
    let scpStubApplied = false;
    let reused = false;
    let stored = false;
    let state: VertexState;
    let outcome: number;

    const looked = arm.barrier ? memory.retrieve(task.features) : null;
    if (looked) {
      memoryRetrieveOps += looked.operations;
      if (looked.operations !== RETRIEVE_OPS) throw new Error("signature retrieve cost drifted");
    }
    if (arm.barrier && barrierAdmit && looked?.record) {
      const accepted = memory.verifyHit(looked.record, task.features, task.taskIndex);
      memoryVerifyOps += accepted.operations;
      if (!accepted.match || accepted.operations !== HIT_VERIFY_OPS) {
        throw new Error(`${arm.id} ${task.taskId} accepted a record that failed the hit check`);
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

    if (stubApplies(arm.scpStub, reused)) {
      const stub = scpStubRoundTrip(state);
      scpStubOps = stub.ops;
      scpStubApplied = true;
      if (stub.label !== SCP_STUB_LABEL || stub.ops !== SCP_STUB_OPS || stub.decoded.some((value, index) => value !== state[index])) {
        throw new Error(`${arm.id} ${task.taskId} 4D-SCP stub round trip failed`);
      }
    } else if (arm.id === "F" && reused && scpStubOps !== 0) {
      throw new Error(`${arm.id} ${task.taskId} counted stub operations on a reused task`);
    }

    const reference = baseline === null ? { state, outcome } : baseline[task.taskIndex];
    if (!reference) throw new Error("missing Baseline reference");
    const exact = countBitExact({ state, outcome }, reference);
    memoryVerifyOps += exact.operations;
    if (!exact.match || exact.operations !== BITEXACT_VERIFY_OPS) {
      throw new Error(`${arm.id} ${task.taskId} is not bit-exact with Baseline`);
    }
    references.push({ state: [state[0], state[1], state[2], state[3]], outcome });

    if (arm.barrier && barrierAdmit && !reused) {
      const wrote = memory.store({
        features: task.features,
        state,
        outcome,
        taskIndex: task.taskIndex,
        verifiedSuccess: true,
        probeRejected: true,
      });
      memoryStoreOps += wrote.operations;
      stored = wrote.stored;
      if (!wrote.stored || wrote.reason !== "stored" || wrote.operations !== STORE_OPS) {
        throw new Error(`${arm.id} ${task.taskId} did not store a verified miss`);
      }
    }

    const expectedRetrieve = RETRIEVE_OPS + (arm.barrier ? RETRIEVE_OPS : 0);
    const expectedVerify = PROBE_VERIFY_OPS + BITEXACT_VERIFY_OPS + (reused ? HIT_VERIFY_OPS : 0);
    const expectedStore = stored ? STORE_OPS : 0;
    if (memoryRetrieveOps !== expectedRetrieve || memoryVerifyOps !== expectedVerify || memoryStoreOps !== expectedStore) {
      throw new Error(`${arm.id} ${task.taskId} memory cost drifted from the declared counters`);
    }

    const row: TaskRow = {
      taskId: task.taskId,
      taskIndex: task.taskIndex,
      pass: task.pass,
      seed: task.seed,
      unique: task.unique,
      signature: task.signature,
      reused,
      newlyComputed: !reused,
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
      memoryStoreOps,
      memoryRetrieveOps,
      memoryVerifyOps,
      barrierLoopOps,
      scpStubOps,
      scpStubApplied,
      computationsAvoided,
      totalOps: 0,
      candidateX,
      barrierIterations,
      barrierConverged,
      barrierAdmit,
    };
    rows.push({ ...row, totalOps: totalOf(row) });
  }
  return { rows, references };
}

function sum(rows: readonly TaskRow[], key: keyof TaskRow): number {
  return rows.reduce((total, row) => total + Number(row[key]), 0);
}

export function armReport(rows: readonly TaskRow[], arm: (typeof ARM_LIST)[number]) {
  const totalOps = sum(rows, "totalOps");
  const computeOps = sum(rows, "computeOps");
  const communicationOps = sum(rows, "communicationOps");
  const edgeMessages = sum(rows, "edgeMessages");
  const memoryStoreOps = sum(rows, "memoryStoreOps");
  const memoryRetrieveOps = sum(rows, "memoryRetrieveOps");
  const memoryVerifyOps = sum(rows, "memoryVerifyOps");
  const barrierLoopOps = sum(rows, "barrierLoopOps");
  const scpStubOps = sum(rows, "scpStubOps");
  const computationsAvoided = sum(rows, "computationsAvoided");
  const parts = computeOps + communicationOps + memoryStoreOps + memoryRetrieveOps + memoryVerifyOps + barrierLoopOps + scpStubOps;
  if (parts !== totalOps) throw new Error(`${arm.id} totalOps is not the sum of the counted channels`);
  const verifiedOutcomes = rows.filter((row) => row.bitExact && row.probeRejected).length;
  const probesRejected = rows.filter((row) => row.probeRejected).length;
  const bitExactMatches = rows.filter((row) => row.bitExact).length;
  if (verifiedOutcomes !== rows.length || probesRejected !== rows.length || bitExactMatches !== rows.length) {
    throw new Error(`${arm.id} lost a verified outcome or accepted a probe`);
  }
  if (totalOps <= 0) throw new Error(`${arm.id} totalOps must be positive`);
  const reusedRows = rows.filter((row) => row.reused);
  const computedRows = rows.filter((row) => row.newlyComputed);
  return {
    id: arm.id,
    arm: arm.arm,
    label: arm.label,
    detail: arm.detail,
    barrier: arm.barrier,
    scpStub: arm.scpStub,
    scpStubLabel: arm.scpStub === "off" ? null : SCP_STUB_LABEL,
    totalOps,
    computeOps,
    edgeMessages,
    communicationOps,
    memoryStoreOps,
    memoryRetrieveOps,
    memoryVerifyOps,
    memoryOps: memoryStoreOps + memoryRetrieveOps + memoryVerifyOps,
    barrierLoopOps,
    scpStubOps,
    scpStubOpsOnReusedTasks: reusedRows.reduce((total, row) => total + row.scpStubOps, 0),
    scpStubOpsOnNewlyComputedTasks: computedRows.reduce((total, row) => total + row.scpStubOps, 0),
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
    reused: reusedRows.length,
    newlyComputed: computedRows.length,
    stored: rows.filter((row) => row.stored).length,
    rows,
  };
}

export type ArmReport = ReturnType<typeof armReport>;

export function exactLeverageBeats(verifiedLeft: number, totalOpsLeft: number, verifiedRight: number, totalOpsRight: number): boolean {
  if (verifiedLeft <= 0 || totalOpsLeft <= 0 || verifiedRight <= 0 || totalOpsRight <= 0) return false;
  return verifiedLeft * totalOpsRight > verifiedRight * totalOpsLeft;
}

export function decideVerdict(input: {
  readonly tasks: number;
  readonly baselineVerified: number;
  readonly verifiedB: number;
  readonly totalOpsB: number;
  readonly verifiedD: number;
  readonly totalOpsD: number;
  readonly verifiedF: number;
  readonly totalOpsF: number;
  readonly bitExactAll: boolean;
  readonly probesAll: boolean;
}): { readonly verdict: Verdict; readonly leverageFvsB: number | null; readonly leverageFvsD: number | null; readonly fBeatsB: boolean } {
  const counts = [input.baselineVerified, input.verifiedB, input.totalOpsB, input.verifiedD, input.totalOpsD, input.verifiedF, input.totalOpsF];
  const finite = counts.every((value) => Number.isFinite(value) && value > 0);
  if (!finite || input.tasks <= 0) {
    return { verdict: "INSUFFICIENT_EVIDENCE", leverageFvsB: null, leverageFvsD: null, fBeatsB: false };
  }
  const leverageFvsB = round12((input.verifiedF / input.totalOpsF) / (input.verifiedB / input.totalOpsB));
  const leverageFvsD = round12((input.verifiedF / input.totalOpsF) / (input.verifiedD / input.totalOpsD));
  const fBeatsB = exactLeverageBeats(input.verifiedF, input.totalOpsF, input.verifiedB, input.totalOpsB);
  const correct = input.bitExactAll
    && input.probesAll
    && input.baselineVerified === input.tasks
    && input.verifiedB === input.tasks
    && input.verifiedD === input.tasks
    && input.verifiedF === input.tasks;
  if (!correct) return { verdict: "NOT MET", leverageFvsB, leverageFvsD, fBeatsB };
  return { verdict: fBeatsB ? "MET" : "NOT MET", leverageFvsB, leverageFvsD, fBeatsB };
}

function interpretationNote(input: {
  readonly verdict: Verdict;
  readonly leverageFvsB: number | null;
  readonly leverageFvsD: number | null;
  readonly fBeatsD: boolean;
  readonly armB: ArmReport;
  readonly armD: ArmReport;
  readonly armF: ArmReport;
}): string {
  const otherF = input.armF.totalOps - input.armF.scpStubOps;
  const otherB = input.armB.totalOps - input.armB.scpStubOps;
  const otherEqual = otherF === otherB
    && input.armF.computeOps === input.armB.computeOps
    && input.armF.communicationOps === input.armB.communicationOps
    && input.armF.memoryStoreOps === input.armB.memoryStoreOps
    && input.armF.memoryRetrieveOps === input.armB.memoryRetrieveOps
    && input.armF.memoryVerifyOps === input.armB.memoryVerifyOps
    && input.armF.barrierLoopOps === input.armB.barrierLoopOps
    && input.armF.edgeMessages === input.armB.edgeMessages;
  const versusD = input.fBeatsD
    ? "Arm F uses fewer counted operations per verified outcome than Arm D."
    : input.leverageFvsD === 1
      ? "Arm F matches Arm D on counted operations per verified outcome."
      : "Arm F uses more counted operations per verified outcome than Arm D.";
  const outside = otherEqual
    ? `Outside stub operations, Arm F and Arm B counted the same compute, communication, memory, barrier, and edge-message operations (${otherB} non-stub operations).`
    : `Outside stub operations, Arm F counted ${otherF} and Arm B counted ${otherB}.`;
  return [
    `Arm F applied the 4D-SCP STUB on ${input.armF.newlyComputed} newly computed tasks (${input.armF.scpStubOpsOnNewlyComputedTasks} stub operations) and recorded ${input.armF.scpStubOpsOnReusedTasks} stub operations on ${input.armF.reused} reused tasks.`,
    `Arm B recorded ${input.armB.scpStubOps} stub operations. Arm D recorded ${input.armD.scpStubOps} stub operations, including ${input.armD.scpStubOpsOnReusedTasks} on reused tasks.`,
    outside,
    `Verified outcomes were ${input.armF.correctness.verifiedOutcomes} for Arm F, ${input.armB.correctness.verifiedOutcomes} for Arm B, and ${input.armD.correctness.verifiedOutcomes} for Arm D.`,
    `leverageFvsB is ${input.leverageFvsB}. The success condition requires leverageFvsB > 1.0, evaluated as verified_F * totalOps_B > verified_B * totalOps_F, together with 100% verified outcomes, 100% probe rejection, and 100% bit-exact matches versus Baseline.`,
    `The verdict is ${input.verdict}.`,
    `${versusD} leverageFvsD is ${input.leverageFvsD}. That comparison is a secondary diagnostic and is not the success condition.`,
    "The 4D-SCP STUB is a bit-exact lossless delta placeholder, not the RTL 4D-SCP hardware. No byte, energy, or bandwidth saving is claimed. No counted operation was omitted to change the verdict.",
  ].join(" ");
}

export function preregistrationBody(tasks: readonly VirtualSiliconV01Task[]) {
  const costs = declaredCellCosts();
  const geometry = geometrySummary();
  return {
    format: "virtual-silicon-v0.1-preregistration",
    milestone: "V0.1",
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
    reserved_seed_rule: "A fresh seed is rejected when its decimal digits occur anywhere under fixtures/ or scripts/ outside this pre-registration and its result fixture, or when it is a seed already used by an earlier experiment, including Virtual Silicon V0, BarrierNode v1, Adaptive v4, Adaptive v3, Adaptive v2, the superlinear leverage run, and the reserved seeds. Those earlier integers are not copied into this document.",
    stream_passes: STREAM_PASSES,
    uniques_per_seed: UNIQUES_PER_SEED,
    geometry,
    cell: {
      modulus: 65536,
      vertex_steps: 8,
      face_steps: 4,
      state: "S_i is four integers produced by this task. It is not a running accumulator across tasks.",
      costs,
      same_cell_as_v0: true,
      same_barrier_node_path_as_v0: true,
    },
    cost_rules: {
      total_ops: TOTAL_OPS_RULE,
      memory: "Every arm rejects an unverified probe before the cell runs and retrieves a future probe signature that is never stored. Both must fail closed. BarrierNode arms may read only a verified record whose source task index is strictly less than the current task. A record is written only after the task matches Baseline bit-exactly and the unverified probe was rejected. Baseline does not store and does not reuse. This is the Virtual Silicon V0 causal verified-experience path.",
      coupling: COUPLING_RULE,
      leverage_f_vs_b: LEVERAGE_F_VS_B,
      leverage_f_vs_d: LEVERAGE_F_VS_D,
      success_condition: SUCCESS_CONDITION,
      verdict_rule: VERDICT_RULE,
      barrier_loop_ops_per_enabled_task: BARRIER_DECLARED.expectedBarrierLoopOpsPerTask,
      probe_verify_ops: PROBE_VERIFY_OPS,
      retrieve_ops: RETRIEVE_OPS,
      hit_verify_ops: HIT_VERIFY_OPS,
      store_ops: STORE_OPS,
      bitexact_verify_ops: BITEXACT_VERIFY_OPS,
      scp_stub_ops_per_application: SCP_STUB_OPS,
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
    arms: ARM_LIST.map((arm) => ({
      id: arm.id,
      arm: arm.arm,
      label: arm.label,
      barrier: arm.barrier,
      scpStub: arm.scpStub,
      detail: arm.detail,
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

export function sealVirtualSiliconV01Preregistration(): {
  readonly text: string;
  readonly hash: string;
  readonly fileSha256: string;
  readonly tasks: readonly VirtualSiliconV01Task[];
} {
  const tasks = buildVirtualSiliconV01Tasks();
  const source = preregistrationBody(tasks);
  const prereg = seal(source, "preregistrationHash");
  if (sha256Text(stableJson(source)) !== prereg.hash) throw new Error("preregistration hash drifted before the run");
  if (prereg.text.includes("\"totalOps\"") || prereg.text.includes("\"leverageFvsB\"") || prereg.text.includes("\"verdict\"")) {
    throw new Error("preregistration contains a measured result field");
  }
  return { text: prereg.text, hash: prereg.hash, fileSha256: sha256Text(prereg.text), tasks };
}

export function buildVirtualSiliconV01Fixture(): {
  text: string;
  hash: string;
  fileSha256: string;
  preregText: string;
  preregHash: string;
  preregFileSha256: string;
} {
  const prereg = sealVirtualSiliconV01Preregistration();
  const demonstration = demonstrateBarrierNode();
  if (Object.values(demonstration).some((value) => value !== true)) {
    throw new Error("BarrierNode v1 contract demonstration failed");
  }
  const identity = readOnlySystemIdentity();
  const baselineRun = runArm(prereg.tasks, ARM_LIST[0], null);
  const armBRun = runArm(prereg.tasks, ARM_LIST[1], baselineRun.references);
  const armDRun = runArm(prereg.tasks, ARM_LIST[2], baselineRun.references);
  const armFRun = runArm(prereg.tasks, ARM_LIST[3], baselineRun.references);
  const reports = [
    armReport(baselineRun.rows, ARM_LIST[0]),
    armReport(armBRun.rows, ARM_LIST[1]),
    armReport(armDRun.rows, ARM_LIST[2]),
    armReport(armFRun.rows, ARM_LIST[3]),
  ];
  const costs = declaredCellCosts();
  const cold = FRESH_SEEDS.length * UNIQUES_PER_SEED;
  const repeats = prereg.tasks.length - cold;
  for (const report of reports) {
    if (report.correctness.probesRejected !== prereg.tasks.length) throw new Error(`${report.id} probe rejection is not 100%`);
    if (report.correctness.bitExactMatchRate !== 1) throw new Error(`${report.id} is not bit-exact`);
    if (report.barrier) {
      if (report.reused !== repeats || report.stored !== cold || report.newlyComputed !== cold) {
        throw new Error(`${report.id} reuse counts drifted`);
      }
      if (report.computationsAvoided !== repeats * costs.computeOps) throw new Error(`${report.id} avoided-computation count drifted`);
      if (report.barrierLoopOps !== prereg.tasks.length * BARRIER_DECLARED.expectedBarrierLoopOpsPerTask) {
        throw new Error(`${report.id} barrier loop total drifted`);
      }
    } else if (report.reused !== 0 || report.stored !== 0 || report.computationsAvoided !== 0 || report.barrierLoopOps !== 0) {
      throw new Error(`${report.id} recorded reuse or barrier cost while the barrier was off`);
    }
    if (report.rows.some((row) => row.newestVisibleTaskIndex >= row.taskIndex || !row.futureProbeMiss || !row.probeRejected || !row.bitExact)) {
      throw new Error(`${report.id} broke the causal or correctness check`);
    }
    for (const row of report.rows) {
      const expectStub = stubApplies(report.scpStub, row.reused);
      if (row.scpStubApplied !== expectStub) throw new Error(`${report.id} ${row.taskId} stub application drifted`);
      if (row.scpStubOps !== (expectStub ? SCP_STUB_OPS : 0)) throw new Error(`${report.id} ${row.taskId} stub op count drifted`);
      if (row.reused && (row.computeOps !== 0 || row.communicationOps !== 0 || row.edgeMessages !== 0 || row.computationsAvoided !== costs.computeOps)) {
        throw new Error(`${report.id} ${row.taskId} reused task still computed`);
      }
      if (!row.reused && (row.computeOps !== costs.computeOps || row.edgeMessages !== costs.edgeMessages || row.communicationOps !== costs.communicationOps || row.computationsAvoided !== 0)) {
        throw new Error(`${report.id} ${row.taskId} miss did not pay the full cell`);
      }
    }
  }
  const baseline = reports[0]!;
  const armB = reports[1]!;
  const armD = reports[2]!;
  const armF = reports[3]!;
  if (armF.scpStubOpsOnReusedTasks !== 0) throw new Error("Arm F counted stub operations on reused tasks");
  if (armB.scpStubOps !== 0 || armB.scpStubOpsOnReusedTasks !== 0 || armB.scpStubOpsOnNewlyComputedTasks !== 0) {
    throw new Error("Arm B counted stub operations");
  }
  if (armD.scpStubOps !== prereg.tasks.length * SCP_STUB_OPS) throw new Error("Arm D did not apply the stub on every task");
  const bitExactAll = reports.every((report) => report.correctness.bitExactMatchRate === 1 && report.correctness.bitExactMatches === prereg.tasks.length);
  const probesAll = reports.every((report) => report.correctness.probeRejectionRate === 1 && report.correctness.probesRejected === prereg.tasks.length);
  const decision = decideVerdict({
    tasks: prereg.tasks.length,
    baselineVerified: baseline.correctness.verifiedOutcomes,
    verifiedB: armB.correctness.verifiedOutcomes,
    totalOpsB: armB.totalOps,
    verifiedD: armD.correctness.verifiedOutcomes,
    totalOpsD: armD.totalOps,
    verifiedF: armF.correctness.verifiedOutcomes,
    totalOpsF: armF.totalOps,
    bitExactAll,
    probesAll,
  });
  if (decision.verdict === "INSUFFICIENT_EVIDENCE" || decision.leverageFvsB === null || decision.leverageFvsD === null) {
    throw new Error("the sealed run produced counts that cannot evaluate the pre-registered formula");
  }
  const fBeatsD = exactLeverageBeats(armF.correctness.verifiedOutcomes, armF.totalOps, armD.correctness.verifiedOutcomes, armD.totalOps);
  const note = interpretationNote({
    verdict: decision.verdict,
    leverageFvsB: decision.leverageFvsB,
    leverageFvsD: decision.leverageFvsD,
    fBeatsD,
    armB,
    armD,
    armF,
  });
  if (!note.includes("4D-SCP STUB") || !note.includes(decision.verdict)) {
    throw new Error("interpretation note dropped the stub label or the verdict");
  }
  const body = {
    format: "virtual-silicon-v0.1",
    milestone: "V0.1",
    status: V01_STATUS,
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
    preregistration_file_sha256: prereg.fileSha256,
    preregistration_path: V01_PREREG_PATH,
    fresh_seeds: [...FRESH_SEEDS],
    suite: {
      seeds: [...FRESH_SEEDS],
      passes: STREAM_PASSES,
      uniques_per_seed: UNIQUES_PER_SEED,
      tasks: prereg.tasks.length,
      cold_tasks: cold,
      repeat_tasks: repeats,
    },
    leverage_formula: LEVERAGE_F_VS_B,
    leverage_f_vs_d_formula: LEVERAGE_F_VS_D,
    success_condition: SUCCESS_CONDITION,
    verdict_rule: VERDICT_RULE,
    total_ops_rule: TOTAL_OPS_RULE,
    coupling_rule: COUPLING_RULE,
    verified_B: armB.correctness.verifiedOutcomes,
    totalOps_B: armB.totalOps,
    verified_D: armD.correctness.verifiedOutcomes,
    totalOps_D: armD.totalOps,
    verified_F: armF.correctness.verifiedOutcomes,
    totalOps_F: armF.totalOps,
    cross_f_versus_b: {
      verified_F_times_totalOps_B: armF.correctness.verifiedOutcomes * armB.totalOps,
      verified_B_times_totalOps_F: armB.correctness.verifiedOutcomes * armF.totalOps,
      f_beats_b: decision.fBeatsB,
    },
    cross_f_versus_d: {
      verified_F_times_totalOps_D: armF.correctness.verifiedOutcomes * armD.totalOps,
      verified_D_times_totalOps_F: armD.correctness.verifiedOutcomes * armF.totalOps,
      f_beats_d: fBeatsD,
    },
    leverageFvsB: decision.leverageFvsB,
    leverageFvsD: decision.leverageFvsD,
    verdict: decision.verdict,
    interpretation: note,
    scp_stub: {
      label: SCP_STUB_LABEL,
      kind: SCP_STUB_KIND,
      is_rtl_hardware: false,
      wired_to_production: false,
      compression_bytes_claimed: false,
      encoded_integers: SCP_STUB_ENCODED_INTEGERS,
      raw_integers: SCP_STUB_RAW_INTEGERS,
      ops_per_application: SCP_STUB_OPS,
      arm_b: "never applied",
      arm_d: "applied on every task",
      arm_f: "applied only on newly computed tasks",
    },
    arms: reports.map((report) => {
      const { rows, ...summary } = report;
      void rows;
      return summary;
    }),
    rows: {
      baseline: reports[0]!.rows,
      B: reports[1]!.rows,
      D: reports[2]!.rows,
      F: reports[3]!.rows,
    },
    system_model: identity,
    barrier_contract_demonstration: demonstration,
    replay: {
      command: V01_REPLAY_COMMAND,
      check: V01_CHECK_COMMAND,
      fixture: V01_FIXTURE_PATH,
      preregistration: V01_PREREG_PATH,
    },
    software_host_timing: { stored: false },
    hash_note: "fixture_sha256 is the SHA-256 of the canonical JSON body with that field removed. The file SHA-256 is the SHA-256 of the sealed file. preregistrationHash was sealed before Baseline, Arm B, Arm D, and Arm F ran.",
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
