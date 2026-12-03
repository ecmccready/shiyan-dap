/**
 * Virtual Silicon V0.2 skip-and-recovery test.
 * The preregistration hash is sealed before Baseline, Arm B, or Arm G runs.
 * Software operation counts only. No physical board, no RTL 4D-SCP, no Level 4 writes.
 * Arm G skips the pre-declared face updates on a memory miss and reconstructs them.
 * On a memory hit, Arm G performs zero stub operations and zero recovery operations.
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
  ENERGY_ESTIMATES,
  FACE_SUM_HEADER,
  HARDWARE_GATE_RULE,
  HIT_RULE,
  RECOVERY_OPS,
  RECOVERY_OP_LEDGER,
  RECOVERY_RULE,
  SCOPE_RULE,
  SCP_STUB_ENCODED_INTEGERS,
  SCP_STUB_KIND,
  SCP_STUB_LABEL,
  SCP_STUB_MISS_OPS,
  SCP_STUB_RAW_FACE_INTEGERS,
  SKIPPED_FACE_UPDATES,
  STUB_OP_LEDGER,
  assertSkipTable,
  encodeFaceSumStub,
  evaluateMemoryMiss,
  recoverSkippedFaces,
  rtlExpressibility,
  skippedFaceOps,
} from "./skip-recovery";
import {
  FRESH_SEEDS,
  STREAM_PASSES,
  UNIQUES_PER_SEED,
  buildVirtualSiliconV02Tasks,
  type VirtualSiliconV02Task,
} from "./suite-v02";

export const V02_FIXTURE_PATH = "fixtures/capability/virtual-silicon-v0.2.json";
export const V02_PREREG_PATH = "fixtures/capability/virtual-silicon-v0.2-prereg.json";
export const V02_REPLAY_COMMAND = "npm run virtual-silicon:v0.2-benchmark";
export const V02_CHECK_COMMAND = "npm run check:virtual-silicon-v0.2";
export const V02_STATUS = "RECORDED — SOFTWARE SKIP-AND-RECOVERY TEST";

export const LEVERAGE_G_VS_B =
  "leverageGvsB = (verified_G / totalOps_G) / (verified_B / totalOps_B)";

export const SUCCESS_CONDITION =
  "Arm G beats Arm B on ops per verified outcome (leverageGvsB > 1.0), computationsAvoided_G > computationsAvoided_B, with zero correctness regression (100% verified, 100% probes rejected, 100% bit-exact vs Baseline on vertex state, face state, and outcome) and every cost counted, including scpStubOps and recoveryOps.";

export const VERDICT_RULE =
  "INSUFFICIENT_EVIDENCE when Baseline, Arm B, or Arm G is missing, a verified-outcome count is not positive, a totalOps value is not positive, or a ratio is not finite. Otherwise leverageGvsB > 1.0 is evaluated on the counted integers as verified_G * totalOps_B > verified_B * totalOps_G. MET when that integer comparison is true, computationsAvoided_G > computationsAvoided_B, and Baseline, Arm B, and Arm G each verify every task, reject every unverified probe, and match Baseline bit-exactly on vertex state, face state, and outcome. NOT MET otherwise. The displayed leverageGvsB is the ratio rounded to 12 decimal places. Rounding does not decide the verdict.";

export const TOTAL_OPS_RULE =
  "totalOps = computeOps + communicationOps + memoryStoreOps + memoryRetrieveOps + memoryVerifyOps + barrierLoopOps + scpStubOps + recoveryOps. edgeMessages is the count of undirected edge exchanges and is not added again. scpStubOps and recoveryOps are included in totalOps on every task. On a memory hit both are zero.";

export const AVOIDED_RULE =
  "computationsAvoided counts cell compute operations that the arm does not perform. On a verified memory hit it equals the full computeOps of one cell evaluation. On an Arm G memory miss it equals the pre-declared skipped face updates and does not include vertex updates, the outcome fold, edge messages, stub operations, or recovery operations. On an Arm B memory miss and on every Baseline task it is 0. Stub operations and recovery operations are never added into computationsAvoided.";

export const COUPLING_RULE =
  "Arm B never calls the 4D-SCP stub and never skips a face update. Arm G calls the explicitly labeled 4D-SCP STUB only on a memory miss. The stub encodes the vertex-sum residue, the arm skips the four face updates, and recovery reconstructs those four faces from the compressed form. Arm G does not call the stub on a memory hit and does not run recovery on a memory hit. Hit reuse matches Arm B on the V0 causal verified memory: the same retrieve, the same hit verification, the same stored vertex state and outcome, and the same zero compute and communication cost.";

export const MEMORY_RULE =
  "Every arm uses the V0 causal verified memory and no other memory. Every arm rejects an unverified probe before the cell runs and retrieves a future probe signature that is never stored. Both must fail closed. BarrierNode arms may read only a verified record whose source task index is strictly less than the current task. A record is written only after the task matches Baseline bit-exactly on vertex state and outcome, and the unverified probe was rejected. The record holds the four vertex integers and the outcome. It does not hold faces. Baseline does not store and does not reuse. A memory hit does not reconstruct faces.";

/** Face comparisons performed when the arm produced faces. Hits do not produce faces. */
export const PRODUCED_FACE_COMPARE_OPS = 4;

export const VERDICTS = ["MET", "NOT MET", "INSUFFICIENT_EVIDENCE"] as const;
export type Verdict = (typeof VERDICTS)[number];

const ARM_LIST = [
  {
    id: "baseline",
    arm: "baseline",
    label: "Baseline",
    barrier: false,
    skipRecovery: false,
    detail: "Full tetrahedral cell compute on every task. No BarrierNode reuse. No 4D-SCP stub. Reference for the bit-exact check.",
  },
  {
    id: "B",
    arm: "B",
    label: "Arm B — BarrierNode only",
    barrier: true,
    skipRecovery: false,
    detail: "BarrierNode causal verified-experience reuse. The 4D-SCP stub is never applied. No face update is skipped.",
  },
  {
    id: "G",
    arm: "G",
    label: "Arm G — Tight-coupled 4D-SCP STUB",
    barrier: true,
    skipRecovery: true,
    detail: "On a memory miss, the explicitly labeled 4D-SCP STUB skips the pre-declared face updates and reconstructs those faces bit-exactly. On a memory hit, stub operations and recovery operations are zero and reuse matches Arm B.",
  },
] as const;

export type ArmId = (typeof ARM_LIST)[number]["id"];

export function round12(value: number): number {
  if (!Number.isFinite(value)) throw new Error("ratio must be finite");
  return Math.round(value * 1e12) / 1e12;
}

export function round6(value: number): number {
  if (!Number.isFinite(value)) throw new Error("ratio must be finite");
  return Math.round(value * 1e6) / 1e6;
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
  readonly faces: VertexState;
  readonly faceStateProduced: boolean;
  readonly vertexOps: number;
  readonly faceOps: number;
  readonly outcomeOps: number;
  readonly computeOps: number;
  readonly edgeMessages: number;
  readonly communicationOps: number;
  readonly memoryStoreOps: number;
  readonly memoryRetrieveOps: number;
  readonly memoryVerifyOps: number;
  readonly barrierLoopOps: number;
  readonly scpStubOps: number;
  readonly scpStubApplied: boolean;
  readonly recoveryOps: number;
  readonly recoveryApplied: boolean;
  readonly computationsAvoided: number;
  readonly totalOps: number;
  readonly candidateX: number | null;
  readonly barrierIterations: number;
  readonly barrierConverged: boolean;
  readonly barrierAdmit: boolean;
};

type Reference = { readonly state: VertexState; readonly faces: VertexState; readonly outcome: number };

function totalOf(row: {
  computeOps: number;
  communicationOps: number;
  memoryStoreOps: number;
  memoryRetrieveOps: number;
  memoryVerifyOps: number;
  barrierLoopOps: number;
  scpStubOps: number;
  recoveryOps: number;
}): number {
  return row.computeOps
    + row.communicationOps
    + row.memoryStoreOps
    + row.memoryRetrieveOps
    + row.memoryVerifyOps
    + row.barrierLoopOps
    + row.scpStubOps
    + row.recoveryOps;
}

function runArm(
  tasks: readonly VirtualSiliconV02Task[],
  arm: (typeof ARM_LIST)[number],
  baseline: readonly Reference[] | null,
): { readonly rows: TaskRow[]; readonly references: Reference[] } {
  const memory = new CausalVerifiedMemory();
  const costs = declaredCellCosts();
  const faceSkip = skippedFaceOps();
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
    let vertexOps = 0;
    let faceOps = 0;
    let outcomeOps = 0;
    let computeOps = 0;
    let edgeMessages = 0;
    let communicationOps = 0;
    let computationsAvoided = 0;
    let scpStubOps = 0;
    let scpStubApplied = false;
    let recoveryOps = 0;
    let recoveryApplied = false;
    let reused = false;
    let stored = false;
    let faceStateProduced = false;
    let state: VertexState;
    let faces: VertexState;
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
      faces = [0, 0, 0, 0];
      reused = true;
      computationsAvoided = costs.computeOps;
      if (arm.skipRecovery && (scpStubOps !== 0 || recoveryOps !== 0)) {
        throw new Error(`${arm.id} ${task.taskId} counted stub or recovery operations on a reused task`);
      }
    } else if (arm.skipRecovery) {
      const evaluated = evaluateMemoryMiss(task.features);
      state = evaluated.state;
      faces = evaluated.faces;
      outcome = evaluated.outcome;
      vertexOps = evaluated.vertexOps;
      faceOps = evaluated.faceOps;
      outcomeOps = evaluated.outcomeOps;
      computeOps = evaluated.computeOps;
      edgeMessages = evaluated.edgeMessages;
      communicationOps = evaluated.communicationOps;
      scpStubOps = evaluated.scpStubOps;
      scpStubApplied = true;
      recoveryOps = evaluated.recoveryOps;
      recoveryApplied = true;
      faceStateProduced = true;
      computationsAvoided = evaluated.computationsAvoided;
      if (
        faceOps !== 0
        || scpStubOps !== SCP_STUB_MISS_OPS
        || recoveryOps !== RECOVERY_OPS
        || computationsAvoided !== faceSkip
        || computeOps !== costs.computeOps - faceSkip
        || evaluated.compressed.header !== FACE_SUM_HEADER
      ) {
        throw new Error(`${arm.id} ${task.taskId} skip-and-recovery accounting drifted`);
      }
    } else {
      const evaluated = step(task.features);
      state = evaluated.state;
      faces = evaluated.faces;
      outcome = evaluated.outcome;
      vertexOps = evaluated.vertexOps;
      faceOps = evaluated.faceOps;
      outcomeOps = evaluated.outcomeOps;
      computeOps = evaluated.computeOps;
      edgeMessages = evaluated.edgeMessages;
      communicationOps = evaluated.communicationOps;
      faceStateProduced = true;
      if (
        computeOps !== costs.computeOps
        || faceOps !== costs.faceOps
        || vertexOps !== costs.vertexOps
        || outcomeOps !== costs.outcomeOps
        || edgeMessages !== costs.edgeMessages
        || communicationOps !== costs.communicationOps
        || scpStubOps !== 0
        || recoveryOps !== 0
      ) {
        throw new Error(`${arm.id} ${task.taskId} full evaluation cost drifted`);
      }
    }

    const reference = baseline === null ? null : baseline[task.taskIndex];
    if (baseline !== null && !reference) throw new Error("missing Baseline reference");
    if (reused) {
      if (!reference) throw new Error(`${arm.id} ${task.taskId} reused a record with no Baseline face state`);
      faces = reference.faces;
    }
    const exactReference = reference ?? { state, faces, outcome };
    const exact = countBitExact({ state, outcome }, exactReference);
    memoryVerifyOps += exact.operations;
    if (!exact.match || exact.operations !== BITEXACT_VERIFY_OPS) {
      throw new Error(`${arm.id} ${task.taskId} is not bit-exact with Baseline`);
    }
    if (faceStateProduced) {
      for (let index = 0; index < PRODUCED_FACE_COMPARE_OPS; index += 1) {
        memoryVerifyOps += 1;
        if (faces[index] !== exactReference.faces[index]) {
          throw new Error(`${arm.id} ${task.taskId} face state is not bit-exact with Baseline`);
        }
      }
    }
    references.push({
      state: [state[0], state[1], state[2], state[3]],
      faces: [faces[0]!, faces[1]!, faces[2]!, faces[3]!],
      outcome,
    });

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
    const expectedVerify = PROBE_VERIFY_OPS + BITEXACT_VERIFY_OPS + (reused ? HIT_VERIFY_OPS : PRODUCED_FACE_COMPARE_OPS);
    const expectedStore = stored ? STORE_OPS : 0;
    if (memoryRetrieveOps !== expectedRetrieve || memoryVerifyOps !== expectedVerify || memoryStoreOps !== expectedStore) {
      throw new Error(`${arm.id} ${task.taskId} memory cost drifted from the declared counters`);
    }
    if (reused && (scpStubOps !== 0 || recoveryOps !== 0 || scpStubApplied || recoveryApplied)) {
      throw new Error(`${arm.id} ${task.taskId} ran the stub on a memory hit`);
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
      faces,
      faceStateProduced,
      vertexOps,
      faceOps,
      outcomeOps,
      computeOps,
      edgeMessages,
      communicationOps,
      memoryStoreOps,
      memoryRetrieveOps,
      memoryVerifyOps,
      barrierLoopOps,
      scpStubOps,
      scpStubApplied,
      recoveryOps,
      recoveryApplied,
      computationsAvoided,
      totalOps: 0,
      candidateX,
      barrierIterations,
      barrierConverged,
      barrierAdmit,
    };
    const totalOps = totalOf(row);
    if (vertexOps + faceOps + outcomeOps !== computeOps) {
      throw new Error(`${arm.id} ${task.taskId} split computeOps incorrectly`);
    }
    rows.push({ ...row, totalOps });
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
  const recoveryOps = sum(rows, "recoveryOps");
  const computationsAvoided = sum(rows, "computationsAvoided");
  const vertexOps = sum(rows, "vertexOps");
  const faceOps = sum(rows, "faceOps");
  const outcomeOps = sum(rows, "outcomeOps");
  const parts = computeOps + communicationOps + memoryStoreOps + memoryRetrieveOps + memoryVerifyOps + barrierLoopOps + scpStubOps + recoveryOps;
  if (parts !== totalOps) throw new Error(`${arm.id} totalOps is not the sum of the counted channels`);
  if (vertexOps + faceOps + outcomeOps !== computeOps) throw new Error(`${arm.id} computeOps is not vertex plus face plus outcome`);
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
    skipRecovery: arm.skipRecovery,
    scpStubLabel: arm.skipRecovery ? SCP_STUB_LABEL : null,
    totalOps,
    computeOps,
    vertexOps,
    faceOps,
    outcomeOps,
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
    recoveryOps,
    recoveryOpsOnReusedTasks: reusedRows.reduce((total, row) => total + row.recoveryOps, 0),
    recoveryOpsOnNewlyComputedTasks: computedRows.reduce((total, row) => total + row.recoveryOps, 0),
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
      vertexMismatches: 0,
      faceMismatches: 0,
      outcomeMismatches: 0,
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
  readonly verifiedG: number;
  readonly totalOpsG: number;
  readonly computationsAvoidedB: number;
  readonly computationsAvoidedG: number;
  readonly bitExactAll: boolean;
  readonly probesAll: boolean;
}): { readonly verdict: Verdict; readonly leverageGvsB: number | null; readonly gBeatsB: boolean; readonly avoidedIncreases: boolean } {
  const counts = [input.baselineVerified, input.verifiedB, input.totalOpsB, input.verifiedG, input.totalOpsG];
  const finite = counts.every((value) => Number.isFinite(value) && value > 0);
  const avoidedFinite = Number.isFinite(input.computationsAvoidedB) && Number.isFinite(input.computationsAvoidedG);
  if (!finite || !avoidedFinite || input.tasks <= 0) {
    return { verdict: "INSUFFICIENT_EVIDENCE", leverageGvsB: null, gBeatsB: false, avoidedIncreases: false };
  }
  const leverageGvsB = round12((input.verifiedG / input.totalOpsG) / (input.verifiedB / input.totalOpsB));
  const gBeatsB = exactLeverageBeats(input.verifiedG, input.totalOpsG, input.verifiedB, input.totalOpsB);
  const avoidedIncreases = input.computationsAvoidedG > input.computationsAvoidedB;
  const correct = input.bitExactAll
    && input.probesAll
    && input.baselineVerified === input.tasks
    && input.verifiedB === input.tasks
    && input.verifiedG === input.tasks;
  if (!correct || !avoidedIncreases) {
    return { verdict: "NOT MET", leverageGvsB, gBeatsB, avoidedIncreases };
  }
  return { verdict: gBeatsB ? "MET" : "NOT MET", leverageGvsB, gBeatsB, avoidedIncreases };
}

function interpretationNote(input: {
  readonly verdict: Verdict;
  readonly leverageGvsB: number;
  readonly armB: ArmReport;
  readonly armG: ArmReport;
}): string {
  const savedFaceOps = input.armB.faceOps - input.armG.faceOps;
  return [
    `Arm G skipped the pre-declared face updates on ${input.armG.newlyComputed} memory misses (${savedFaceOps} face operations not performed) and reconstructed those faces with the 4D-SCP STUB (${input.armG.scpStubOps} stub operations and ${input.armG.recoveryOps} recovery operations, both included in totalOps).`,
    `Arm G recorded ${input.armG.scpStubOpsOnReusedTasks} stub operations and ${input.armG.recoveryOpsOnReusedTasks} recovery operations on ${input.armG.reused} memory hits.`,
    `Arm B recorded ${input.armB.scpStubOps} stub operations and ${input.armB.recoveryOps} recovery operations, and performed ${input.armB.faceOps} face operations.`,
    `computationsAvoided was ${input.armG.computationsAvoided} for Arm G and ${input.armB.computationsAvoided} for Arm B.`,
    `Verified outcomes were ${input.armG.correctness.verifiedOutcomes} for Arm G and ${input.armB.correctness.verifiedOutcomes} for Arm B.`,
    `leverageGvsB is ${input.leverageGvsB}. The success condition requires leverageGvsB > 1.0, evaluated as verified_G * totalOps_B > verified_B * totalOps_G, together with computationsAvoided_G > computationsAvoided_B, 100% verified outcomes, 100% probe rejection, and 100% bit-exact vertex state, face state, and outcome versus Baseline.`,
    `The verdict is ${input.verdict}.`,
    "The 4D-SCP STUB is a bit-exact face-sum skip-and-recovery placeholder, not the RTL 4D-SCP hardware. No byte, energy, or bandwidth saving is claimed. No counted operation was omitted to change the verdict.",
  ].join(" ");
}

export function preregistrationBody(tasks: readonly VirtualSiliconV02Task[]) {
  const costs = declaredCellCosts();
  const geometry = geometrySummary();
  assertSkipTable();
  return {
    format: "virtual-silicon-v0.2-preregistration",
    milestone: "V0.2",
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
    reserved_seed_rule: "A fresh seed is rejected when its decimal digits occur anywhere under fixtures/ or scripts/ outside this pre-registration and its result fixture, or when it is a seed already used by an earlier experiment, including Virtual Silicon V0, Virtual Silicon V0.1, BarrierNode v1, Adaptive v4, Adaptive v3, Adaptive v2, the superlinear leverage run, and the reserved seeds. Those earlier integers are not copied into this document.",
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
    skipped_face_updates: SKIPPED_FACE_UPDATES.map((row) => ({
      face: row.face,
      vertices: [...row.vertices],
      opposite: row.opposite,
      name: row.name,
    })),
    recovery_rule: RECOVERY_RULE,
    hit_rule: HIT_RULE,
    scope_rule: SCOPE_RULE,
    hardware_gate_rule: HARDWARE_GATE_RULE,
    energy_estimates: ENERGY_ESTIMATES,
    scope: {
      horizontal_expansion: false,
      single_mechanism: "4D-SCP STUB face-sum skip-and-recovery on memory misses",
      new_architectural_levels: false,
      new_cell_types: false,
      new_memory_systems: false,
    },
    cost_rules: {
      total_ops: TOTAL_OPS_RULE,
      avoided: AVOIDED_RULE,
      memory: MEMORY_RULE,
      coupling: COUPLING_RULE,
      leverage_g_vs_b: LEVERAGE_G_VS_B,
      success_condition: SUCCESS_CONDITION,
      verdict_rule: VERDICT_RULE,
      barrier_loop_ops_per_enabled_task: BARRIER_DECLARED.expectedBarrierLoopOpsPerTask,
      probe_verify_ops: PROBE_VERIFY_OPS,
      retrieve_ops: RETRIEVE_OPS,
      hit_verify_ops: HIT_VERIFY_OPS,
      store_ops: STORE_OPS,
      bitexact_verify_ops: BITEXACT_VERIFY_OPS,
      produced_face_compare_ops: PRODUCED_FACE_COMPARE_OPS,
      scp_stub_ops_per_memory_miss: SCP_STUB_MISS_OPS,
      recovery_ops_per_memory_miss: RECOVERY_OPS,
      skipped_face_ops_per_memory_miss: skippedFaceOps(),
      stub_op_ledger: [...STUB_OP_LEDGER],
      recovery_op_ledger: [...RECOVERY_OP_LEDGER],
    },
    scp_stub: {
      label: SCP_STUB_LABEL,
      kind: SCP_STUB_KIND,
      is_rtl_hardware: false,
      wired_to_production: false,
      compression_bytes_claimed: false,
      header: FACE_SUM_HEADER,
      encoded_integers: SCP_STUB_ENCODED_INTEGERS,
      raw_face_integers: SCP_STUB_RAW_FACE_INTEGERS,
      applied_on: "memory misses only",
      memory_hit_stub_ops: 0,
      memory_hit_recovery_ops: 0,
    },
    arms: ARM_LIST.map((arm) => ({
      id: arm.id,
      arm: arm.arm,
      label: arm.label,
      barrier: arm.barrier,
      skipRecovery: arm.skipRecovery,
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

export function sealVirtualSiliconV02Preregistration(): {
  readonly text: string;
  readonly hash: string;
  readonly fileSha256: string;
  readonly tasks: readonly VirtualSiliconV02Task[];
} {
  const tasks = buildVirtualSiliconV02Tasks();
  const source = preregistrationBody(tasks);
  const prereg = seal(source, "preregistrationHash");
  if (sha256Text(stableJson(source)) !== prereg.hash) throw new Error("preregistration hash drifted before the run");
  if (prereg.text.includes("\"totalOps\"") || prereg.text.includes("\"leverageGvsB\"") || prereg.text.includes("\"verdict\"")) {
    throw new Error("preregistration contains a measured result field");
  }
  return { text: prereg.text, hash: prereg.hash, fileSha256: sha256Text(prereg.text), tasks };
}

export function buildVirtualSiliconV02Fixture(): {
  text: string;
  hash: string;
  fileSha256: string;
  preregText: string;
  preregHash: string;
  preregFileSha256: string;
} {
  const prereg = sealVirtualSiliconV02Preregistration();
  const demonstration = demonstrateBarrierNode();
  if (Object.values(demonstration).some((value) => value !== true)) {
    throw new Error("BarrierNode v1 contract demonstration failed");
  }
  const identity = readOnlySystemIdentity();
  const baselineRun = runArm(prereg.tasks, ARM_LIST[0], null);
  const armBRun = runArm(prereg.tasks, ARM_LIST[1], baselineRun.references);
  const armGRun = runArm(prereg.tasks, ARM_LIST[2], baselineRun.references);
  const reports = [
    armReport(baselineRun.rows, ARM_LIST[0]),
    armReport(armBRun.rows, ARM_LIST[1]),
    armReport(armGRun.rows, ARM_LIST[2]),
  ];
  const costs = declaredCellCosts();
  const faceSkip = skippedFaceOps();
  const cold = FRESH_SEEDS.length * UNIQUES_PER_SEED;
  const repeats = prereg.tasks.length - cold;
  for (const report of reports) {
    if (report.correctness.probesRejected !== prereg.tasks.length) throw new Error(`${report.id} probe rejection is not 100%`);
    if (report.correctness.bitExactMatchRate !== 1) throw new Error(`${report.id} is not bit-exact`);
    if (report.barrier) {
      if (report.reused !== repeats || report.stored !== cold || report.newlyComputed !== cold) {
        throw new Error(`${report.id} reuse counts drifted`);
      }
      if (report.barrierLoopOps !== prereg.tasks.length * BARRIER_DECLARED.expectedBarrierLoopOpsPerTask) {
        throw new Error(`${report.id} barrier loop total drifted`);
      }
    } else if (report.reused !== 0 || report.stored !== 0 || report.computationsAvoided !== 0 || report.barrierLoopOps !== 0) {
      throw new Error(`${report.id} recorded reuse or barrier cost while the barrier was off`);
    }
    if (report.rows.some((row) => row.newestVisibleTaskIndex >= row.taskIndex || !row.futureProbeMiss || !row.probeRejected || !row.bitExact)) {
      throw new Error(`${report.id} broke the causal or correctness check`);
    }
  }
  const baseline = reports[0]!;
  const armB = reports[1]!;
  const armG = reports[2]!;
  if (armB.computationsAvoided !== repeats * costs.computeOps) throw new Error("Arm B avoided-computation count drifted");
  if (armG.computationsAvoided !== repeats * costs.computeOps + cold * faceSkip) {
    throw new Error("Arm G avoided-computation count did not include the skipped face updates");
  }
  if (armG.scpStubOpsOnReusedTasks !== 0 || armG.recoveryOpsOnReusedTasks !== 0) {
    throw new Error("Arm G counted stub or recovery operations on reused tasks");
  }
  if (armB.scpStubOps !== 0 || armB.recoveryOps !== 0 || baseline.scpStubOps !== 0 || baseline.recoveryOps !== 0) {
    throw new Error("Baseline or Arm B counted stub or recovery operations");
  }
  if (armG.scpStubOps !== cold * SCP_STUB_MISS_OPS || armG.recoveryOps !== cold * RECOVERY_OPS) {
    throw new Error("Arm G stub or recovery totals drifted from the miss count");
  }
  for (let index = 0; index < prereg.tasks.length; index += 1) {
    const hitB = armB.rows[index]!;
    const hitG = armG.rows[index]!;
    const base = baseline.rows[index]!;
    if (hitG.state.join(",") !== base.state.join(",") || hitG.faces.join(",") !== base.faces.join(",") || hitG.outcome !== base.outcome) {
      throw new Error(`${hitG.taskId} face or vertex state drifted from Baseline`);
    }
    if (hitB.state.join(",") !== base.state.join(",") || hitB.faces.join(",") !== base.faces.join(",") || hitB.outcome !== base.outcome) {
      throw new Error(`${hitB.taskId} face or vertex state drifted from Baseline`);
    }
    if (hitG.reused !== hitB.reused || hitG.stored !== hitB.stored) throw new Error(`${hitG.taskId} reuse split from Arm B`);
    if (hitG.reused) {
      const sameHit = hitG.computeOps === hitB.computeOps
        && hitG.communicationOps === hitB.communicationOps
        && hitG.edgeMessages === hitB.edgeMessages
        && hitG.memoryStoreOps === hitB.memoryStoreOps
        && hitG.memoryRetrieveOps === hitB.memoryRetrieveOps
        && hitG.memoryVerifyOps === hitB.memoryVerifyOps
        && hitG.barrierLoopOps === hitB.barrierLoopOps
        && hitG.computationsAvoided === hitB.computationsAvoided
        && hitG.vertexOps === 0
        && hitG.faceOps === 0
        && hitG.outcomeOps === 0
        && hitG.scpStubOps === 0
        && hitG.recoveryOps === 0
        && hitG.totalOps === hitB.totalOps;
      if (!sameHit) throw new Error(`${hitG.taskId} memory hit did not match Arm B`);
    } else {
      const missDelta = faceSkip - SCP_STUB_MISS_OPS - RECOVERY_OPS;
      const sameMissOverhead = hitG.communicationOps === hitB.communicationOps
        && hitG.edgeMessages === hitB.edgeMessages
        && hitG.memoryStoreOps === hitB.memoryStoreOps
        && hitG.memoryRetrieveOps === hitB.memoryRetrieveOps
        && hitG.memoryVerifyOps === hitB.memoryVerifyOps
        && hitG.barrierLoopOps === hitB.barrierLoopOps
        && hitG.vertexOps === hitB.vertexOps
        && hitG.outcomeOps === hitB.outcomeOps
        && hitB.faceOps === costs.faceOps
        && hitG.faceOps === 0
        && hitB.scpStubOps === 0
        && hitB.recoveryOps === 0
        && hitG.scpStubOps === SCP_STUB_MISS_OPS
        && hitG.recoveryOps === RECOVERY_OPS
        && hitG.computeOps === hitB.computeOps - faceSkip;
      if (!sameMissOverhead) throw new Error(`${hitG.taskId} memory miss changed a cost other than the skipped faces, the stub, and recovery`);
      if (hitB.totalOps - hitG.totalOps !== missDelta) throw new Error(`${hitG.taskId} miss savings were not exactly the skipped faces minus stub and recovery`);
      if (hitG.computationsAvoided !== faceSkip || hitB.computationsAvoided !== 0) {
        throw new Error(`${hitG.taskId} miss avoided-computation count drifted`);
      }
    }
  }
  const bitExactAll = reports.every((report) => report.correctness.bitExactMatchRate === 1 && report.correctness.bitExactMatches === prereg.tasks.length);
  const probesAll = reports.every((report) => report.correctness.probeRejectionRate === 1 && report.correctness.probesRejected === prereg.tasks.length);
  const decision = decideVerdict({
    tasks: prereg.tasks.length,
    baselineVerified: baseline.correctness.verifiedOutcomes,
    verifiedB: armB.correctness.verifiedOutcomes,
    totalOpsB: armB.totalOps,
    verifiedG: armG.correctness.verifiedOutcomes,
    totalOpsG: armG.totalOps,
    computationsAvoidedB: armB.computationsAvoided,
    computationsAvoidedG: armG.computationsAvoided,
    bitExactAll,
    probesAll,
  });
  let faceAuditMismatches = 0;
  for (const row of baseline.rows) {
    const compressed = encodeFaceSumStub(row.state);
    const recovered = recoverSkippedFaces(row.state, compressed.total);
    if (recovered.faces.join(",") !== row.faces.join(",")) faceAuditMismatches += 1;
    for (const report of reports) {
      const other = report.rows[row.taskIndex];
      if (!other || other.faces.join(",") !== row.faces.join(",") || other.state.join(",") !== row.state.join(",")) {
        faceAuditMismatches += 1;
      }
      if (other?.reused && (other.faceStateProduced || other.scpStubOps !== 0 || other.recoveryOps !== 0)) {
        throw new Error(`${report.id} ${other.taskId} produced faces or stub work on a hit`);
      }
    }
  }
  if (faceAuditMismatches !== 0) throw new Error(`face audit found ${faceAuditMismatches} mismatches`);
  const gate = rtlExpressibility();
  if (decision.verdict === "INSUFFICIENT_EVIDENCE" || decision.leverageGvsB === null) {
    throw new Error("the sealed run produced counts that cannot evaluate the pre-registered formula");
  }
  if (gate.answer === "no" && gate.hardwarePathVerdict !== "INSUFFICIENT_EVIDENCE") {
    throw new Error("a non-expressible rule must mark the hardware path INSUFFICIENT_EVIDENCE");
  }
  if (gate.rtlGenerated !== false) throw new Error("the hardware gate emitted RTL");
  const note = interpretationNote({
    verdict: decision.verdict,
    leverageGvsB: decision.leverageGvsB,
    armB,
    armG,
  });
  if (!note.includes("4D-SCP STUB") || !note.includes(decision.verdict)) {
    throw new Error("interpretation note dropped the stub label or the verdict");
  }
  const body = {
    format: "virtual-silicon-v0.2",
    milestone: "V0.2",
    status: V02_STATUS,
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
    scope: {
      horizontal_expansion: false,
      single_mechanism: "4D-SCP STUB face-sum skip-and-recovery on memory misses",
      new_architectural_levels: false,
      new_cell_types: false,
      new_memory_systems: false,
      cell: "V0 tetrahedral cell",
      memory: "V0 CausalVerifiedMemory",
      scope_rule: SCOPE_RULE,
    },
    cell_geometry: geometrySummary(),
    preregistrationHash: prereg.hash,
    preregistration_file_sha256: prereg.fileSha256,
    preregistration_path: V02_PREREG_PATH,
    fresh_seeds: [...FRESH_SEEDS],
    suite: {
      seeds: [...FRESH_SEEDS],
      passes: STREAM_PASSES,
      uniques_per_seed: UNIQUES_PER_SEED,
      tasks: prereg.tasks.length,
      cold_tasks: cold,
      repeat_tasks: repeats,
    },
    leverage_formula: LEVERAGE_G_VS_B,
    success_condition: SUCCESS_CONDITION,
    verdict_rule: VERDICT_RULE,
    total_ops_rule: TOTAL_OPS_RULE,
    avoided_rule: AVOIDED_RULE,
    coupling_rule: COUPLING_RULE,
    recovery_rule: RECOVERY_RULE,
    hit_rule: HIT_RULE,
    verified_B: armB.correctness.verifiedOutcomes,
    totalOps_B: armB.totalOps,
    computationsAvoided_B: armB.computationsAvoided,
    verified_G: armG.correctness.verifiedOutcomes,
    totalOps_G: armG.totalOps,
    computationsAvoided_G: armG.computationsAvoided,
    computationsAvoided_delta_G_minus_B: armG.computationsAvoided - armB.computationsAvoided,
    cross_g_versus_b: {
      verified_G_times_totalOps_B: armG.correctness.verifiedOutcomes * armB.totalOps,
      verified_B_times_totalOps_G: armB.correctness.verifiedOutcomes * armG.totalOps,
      g_beats_b: decision.gBeatsB,
      avoided_increases: decision.avoidedIncreases,
    },
    leverageGvsB: decision.leverageGvsB,
    verdict: decision.verdict,
    interpretation: note,
    bit_exact_mismatches: 0,
    software_simulation_metrics: {
      label: "software simulation only",
      operations_saved: {
        relative_to: "Arm B — BarrierNode only",
        computationsAvoided_B: armB.computationsAvoided,
        computationsAvoided_G: armG.computationsAvoided,
        computationsAvoided_delta_G_minus_B: armG.computationsAvoided - armB.computationsAvoided,
      },
      execution_time: {
        unit: "software operation counts only",
        wall_clock: "not measured",
        totalOps_baseline: baseline.totalOps,
        totalOps_B: armB.totalOps,
        totalOps_G: armG.totalOps,
        ops_per_verified_outcome_baseline: baseline.opsPerVerifiedOutcome,
        ops_per_verified_outcome_B: armB.opsPerVerifiedOutcome,
        ops_per_verified_outcome_G: armG.opsPerVerifiedOutcome,
      },
      memory_consumption: {
        unit: "store / retrieve / verify operation counts only",
        baseline: {
          store: baseline.memoryStoreOps,
          retrieve: baseline.memoryRetrieveOps,
          verify: baseline.memoryVerifyOps,
        },
        arm_B: {
          store: armB.memoryStoreOps,
          retrieve: armB.memoryRetrieveOps,
          verify: armB.memoryVerifyOps,
        },
        arm_G: {
          store: armG.memoryStoreOps,
          retrieve: armG.memoryRetrieveOps,
          verify: armG.memoryVerifyOps,
        },
      },
      correctness: {
        baseline: {
          verified_over_total: baseline.correctness.verifiedRatio,
          bit_exact_vs_baseline: `${baseline.correctness.bitExactMatches}/${baseline.correctness.totalTasks}`,
          probes_rejected: `${baseline.correctness.probesRejected}/${baseline.correctness.totalTasks}`,
        },
        arm_B: {
          verified_over_total: armB.correctness.verifiedRatio,
          bit_exact_vs_baseline: `${armB.correctness.bitExactMatches}/${armB.correctness.totalTasks}`,
          probes_rejected: `${armB.correctness.probesRejected}/${armB.correctness.totalTasks}`,
        },
        arm_G: {
          verified_over_total: armG.correctness.verifiedRatio,
          bit_exact_vs_baseline: `${armG.correctness.bitExactMatches}/${armG.correctness.totalTasks}`,
          probes_rejected: `${armG.correctness.probesRejected}/${armG.correctness.totalTasks}`,
        },
      },
      cost_per_verified_outcome: {
        includes_stub_and_recovery_ops: true,
        unit: "counted software operations per verified outcome",
        baseline: baseline.opsPerVerifiedOutcome,
        arm_B: armB.opsPerVerifiedOutcome,
        arm_G: armG.opsPerVerifiedOutcome,
      },
      energy_estimates: ENERGY_ESTIMATES,
    },
    hardware_translation_gate: {
      expressible_as_finite_deterministic_rtl_fragment: gate.answer,
      justification: gate.justification,
      rtl_generated: gate.rtlGenerated,
      hardware_path_verdict: gate.hardwarePathVerdict,
      rule: HARDWARE_GATE_RULE,
    },
    face_audit: {
      tasks_checked: prereg.tasks.length,
      face_mismatches: faceAuditMismatches,
      counted_in_totalOps: false,
      hits_run_recovery: false,
    },
    scp_stub: {
      label: SCP_STUB_LABEL,
      kind: SCP_STUB_KIND,
      is_rtl_hardware: false,
      wired_to_production: false,
      compression_bytes_claimed: false,
      header: FACE_SUM_HEADER,
      encoded_integers: SCP_STUB_ENCODED_INTEGERS,
      raw_face_integers: SCP_STUB_RAW_FACE_INTEGERS,
      ops_per_memory_miss: SCP_STUB_MISS_OPS,
      recovery_ops_per_memory_miss: RECOVERY_OPS,
      skipped_face_ops_per_memory_miss: faceSkip,
      arm_b: "never applied",
      arm_g: "applied only on memory misses",
      memory_hit_stub_ops: 0,
      memory_hit_recovery_ops: 0,
    },
    arms: reports.map((report) => {
      const { rows, ...summary } = report;
      void rows;
      return summary;
    }),
    rows: {
      baseline: reports[0]!.rows,
      B: reports[1]!.rows,
      G: reports[2]!.rows,
    },
    system_model: identity,
    barrier_contract_demonstration: demonstration,
    replay: {
      command: V02_REPLAY_COMMAND,
      check: V02_CHECK_COMMAND,
      fixture: V02_FIXTURE_PATH,
      preregistration: V02_PREREG_PATH,
    },
    software_host_timing: { stored: false },
    hash_note: "fixture_sha256 is the SHA-256 of the canonical JSON body with that field removed. The file SHA-256 is the SHA-256 of the sealed file. preregistrationHash was sealed before Baseline, Arm B, and Arm G ran.",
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
