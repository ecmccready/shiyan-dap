/**
 * Virtual Silicon V0.3 robustness test.
 * The preregistration hash is sealed before Baseline, Arm B, or Arm G runs.
 * The face-sum skip-and-recovery rule is the V0.2 rule. Bins change miss rate and residue schedule only.
 * Software operation counts only. No physical board and no Level 4 writes.
 */
import {
  BARRIER_DECLARED,
  admitModulation,
  demonstrateBarrierNode,
  readOnlySystemIdentity,
  runContractingBarrier,
} from "../barrier-node";
import { seal, sha256Text, stableJson } from "../hash";
import { decideVerdict, round12, round6, type Verdict } from "./benchmark-v02";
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
import { residueOf } from "./rtl-vectors-v03";
import {
  ENERGY_ESTIMATES,
  FACE_SUM_HEADER,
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
  evaluateMemoryMiss,
  skippedFaceOps,
} from "./skip-recovery";
import {
  FRESH_SEEDS,
  MISS_RATE_BINS,
  RTL_SIM_FEATURE_GRID,
  UNIQUES_PER_SEED,
  buildVirtualSiliconV03Tasks,
  missRateInDeclaredRange,
  type MissRateBinId,
  type VirtualSiliconV03Task,
} from "./suite-v03";

export const V03_FIXTURE_PATH = "fixtures/capability/virtual-silicon-v0.3.json";
export const V03_PREREG_PATH = "fixtures/capability/virtual-silicon-v0.3-prereg.json";
export const V03_RTL_PATH = "fixtures/capability/virtual-silicon-v0.3-rtl.json";
export const V03_REPLAY_COMMAND = "npm run virtual-silicon:v0.3-benchmark";
export const V03_CHECK_COMMAND = "npm run check:virtual-silicon-v0.3";
export const V03_STATUS = "RECORDED — SOFTWARE ROBUSTNESS TEST";

export const SOFTWARE_OP_UNIT_COST = 1;
export const MEMORY_OP_UNIT_COST = 2;
export const PROXY_PRICE_LABEL = "proxy, not market price";

export const ECONOMIC_PROXY_FORMULA =
  "estimatedCostPerVerifiedOutcome = ((totalOps * softwareOpUnitCost) + (memoryOps * memoryOpUnitCost)) / verifiedOutcomes, where memoryOps = memoryStoreOps + memoryRetrieveOps + memoryVerifyOps. softwareOpUnitCost is the frozen integer 1 and memoryOpUnitCost is the frozen integer 2. Both are proxy weights. The label is proxy, not market price. memoryOps are already inside totalOps; the memory term adds the frozen memory weight on those same operations. The numerator is the exact integer (totalOps * softwareOpUnitCost) + (memoryOps * memoryOpUnitCost). The denominator is verifiedOutcomes. estimatedCostPerVerifiedOutcome is that quotient rounded to 12 decimal places.";

export const PNR_DISCLOSURE =
  "software simulation + place-and-route estimate only; power needs real board; not a physical chip claim.";

export const LEVERAGE_G_VS_B =
  "leverageGvsB = (verified_G / totalOps_G) / (verified_B / totalOps_B)";

export const SUCCESS_CONDITION =
  "Inside every pre-declared miss-rate bin, Arm G beats Arm B on ops per verified outcome (leverageGvsB > 1.0), computationsAvoided_G > computationsAvoided_B, with 100% verified outcomes, 100% bit-exact recovery versus Baseline, 100% unverified probes rejected, and every cost counted in totalOps, including scpStubOps and recoveryOps. The overall verdict is MET only when every bin meets that condition. If any bin fails, the overall verdict is NOT MET and failing_bins names the failing bins.";

export const VERDICT_RULE =
  "Each bin uses the V0.2 comparison. INSUFFICIENT_EVIDENCE when Baseline, Arm B, or Arm G is missing, a verified-outcome count is not positive, a totalOps value is not positive, or a ratio is not finite. Otherwise leverageGvsB > 1.0 is evaluated as verified_G * totalOps_B > verified_B * totalOps_G. A bin is MET when that integer comparison is true, computationsAvoided_G > computationsAvoided_B, and Baseline, Arm B, and Arm G each verify every task in the bin, reject every unverified probe, and match Baseline bit-exactly on vertex state, face state, and outcome. A bin is NOT MET otherwise. The overall verdict is MET only when every bin is MET. Otherwise the overall verdict is NOT MET. The displayed leverageGvsB is the ratio rounded to 12 decimal places. Rounding does not decide the verdict. An aggregate ratio across bins is reported and does not override a failing bin.";

export const TOTAL_OPS_RULE =
  "totalOps = computeOps + communicationOps + memoryStoreOps + memoryRetrieveOps + memoryVerifyOps + barrierLoopOps + scpStubOps + recoveryOps. edgeMessages is the count of undirected edge exchanges and is not added again. scpStubOps and recoveryOps are included in totalOps on every task. On a memory hit both are zero.";

export const AVOIDED_RULE =
  "computationsAvoided counts cell compute operations that the arm does not perform. On a verified memory hit it equals the full computeOps of one cell evaluation. On an Arm G memory miss it equals the pre-declared skipped face updates and does not include vertex updates, the outcome fold, edge messages, stub operations, or recovery operations. On an Arm B memory miss and on every Baseline task it is 0. Stub operations and recovery operations are never added into computationsAvoided.";

export const COUPLING_RULE =
  "Arm B never calls the 4D-SCP stub and never skips a face update. Arm G calls the explicitly labeled 4D-SCP STUB only on a memory miss. The stub encodes the vertex-sum residue, the arm skips the four face updates, and recovery reconstructs those four faces from the compressed form. Arm G does not call the stub on a memory hit and does not run recovery on a memory hit. Hit reuse matches Arm B on the V0 causal verified memory.";

export const MEMORY_RULE =
  "Every arm uses the V0 causal verified memory and no other memory. Each miss-rate bin has its own memory. Bins are not concatenated. Every arm rejects an unverified probe before the cell runs and retrieves a future probe signature that is never stored. Both must fail closed. BarrierNode arms may read only a verified record whose source task index is strictly less than the current task. A record is written only after the task matches Baseline bit-exactly on vertex state and outcome, and the unverified probe was rejected. The record holds the four vertex integers and the outcome. It does not hold faces. Baseline does not store and does not reuse. A memory hit does not reconstruct faces.";

export const RESIDUE_RULE =
  "The face-sum residue T is (S0 + S1 + S2 + S3) mod 65536 after the frozen V0 vertex update. A bin's residue distribution is the multiset of T over its cold tasks. Histogram edges are 0, 16384, 32768, 49152, and 65536. The three multisets must be pairwise distinct before the preregistration hash is sealed. Distinctness is a property of the sealed schedules. It is not the leverage success condition.";

export const HARDWARE_GATE_RULE =
  "Move 2 runs only when the overall V0.3 software verdict is MET. If that verdict is NOT MET, the hardware translation gate is INSUFFICIENT_EVIDENCE and no RTL place-and-route number is recorded. If it is MET, experimental Verilog of this same face-sum rule may be simulated and placed on the Lattice ECP5 Versa target LFE5UM-45F with --um-45k, package CABGA381, and router2. LUT, FF, BRAM, and post-route Fmax are copied from that tool output only. If yosys or nextpnr-ecp5 cannot run, the measurement is INSUFFICIENT_EVIDENCE and no LUT, FF, BRAM, or Fmax number is recorded. software simulation + place-and-route estimate only; power needs real board; not a physical chip claim.";

export const RESIDUE_EDGES = [0, 16384, 32768, 49152, 65536] as const;
export const PRODUCED_FACE_COMPARE_OPS = 4;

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

type TaskRow = {
  readonly taskId: string;
  readonly taskIndex: number;
  readonly bin: MissRateBinId;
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
  readonly faceMismatch: boolean;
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

export type EconomicProxy = {
  readonly label: typeof PROXY_PRICE_LABEL;
  readonly softwareOpUnitCost: typeof SOFTWARE_OP_UNIT_COST;
  readonly memoryOpUnitCost: typeof MEMORY_OP_UNIT_COST;
  readonly formula: typeof ECONOMIC_PROXY_FORMULA;
  readonly memoryOps: number;
  readonly numerator: number;
  readonly denominator: number;
  readonly estimatedCostPerVerifiedOutcome: number;
};

export function economicProxy(
  totalOps: number,
  memoryStoreOps: number,
  memoryRetrieveOps: number,
  memoryVerifyOps: number,
  verifiedOutcomes: number,
): EconomicProxy {
  const memoryOps = memoryStoreOps + memoryRetrieveOps + memoryVerifyOps;
  const numerator = totalOps * SOFTWARE_OP_UNIT_COST + memoryOps * MEMORY_OP_UNIT_COST;
  if (!Number.isInteger(numerator) || !Number.isInteger(verifiedOutcomes) || verifiedOutcomes <= 0) {
    throw new Error("economic proxy inputs must be positive integers");
  }
  return {
    label: PROXY_PRICE_LABEL,
    softwareOpUnitCost: SOFTWARE_OP_UNIT_COST,
    memoryOpUnitCost: MEMORY_OP_UNIT_COST,
    formula: ECONOMIC_PROXY_FORMULA,
    memoryOps,
    numerator,
    denominator: verifiedOutcomes,
    estimatedCostPerVerifiedOutcome: round12(numerator / verifiedOutcomes),
  };
}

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
  tasks: readonly VirtualSiliconV03Task[],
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
    if (newestVisibleTaskIndex >= task.taskIndex) throw new Error(`${arm.id} ${task.taskId} can see a future record`);
    const future = memory.retrieve(task.futureProbe);
    if (future.record !== null || future.operations !== RETRIEVE_OPS) throw new Error(`${arm.id} ${task.taskId} failed the future-probe miss`);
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
      if (computeOps !== costs.computeOps || scpStubOps !== 0 || recoveryOps !== 0) {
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
    let faceMismatch = false;
    if (faceStateProduced) {
      for (let index = 0; index < PRODUCED_FACE_COMPARE_OPS; index += 1) {
        memoryVerifyOps += 1;
        if (faces[index] !== exactReference.faces[index]) faceMismatch = true;
      }
    }
    const bitExact = exact.match && !faceMismatch;
    references.push({
      state: [state[0], state[1], state[2], state[3]],
      faces: [faces[0]!, faces[1]!, faces[2]!, faces[3]!],
      outcome,
    });

    if (arm.barrier && barrierAdmit && !reused && bitExact) {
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

    const row: TaskRow = {
      taskId: task.taskId,
      taskIndex: task.taskIndex,
      bin: task.bin,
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
      bitExact,
      faceMismatch,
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
    if (vertexOps + faceOps + outcomeOps !== computeOps) throw new Error(`${arm.id} ${task.taskId} split computeOps incorrectly`);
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
  const faceMismatches = rows.filter((row) => row.faceMismatch).length;
  if (totalOps <= 0) throw new Error(`${arm.id} totalOps must be positive`);
  const reusedRows = rows.filter((row) => row.reused);
  const computedRows = rows.filter((row) => row.newlyComputed);
  if (verifiedOutcomes <= 0) throw new Error(`${arm.id} has no verified outcome`);
  const economic = economicProxy(totalOps, memoryStoreOps, memoryRetrieveOps, memoryVerifyOps, verifiedOutcomes);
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
    recoveryOps,
    recoveryOpsOnReusedTasks: reusedRows.reduce((total, row) => total + row.recoveryOps, 0),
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
      faceMismatches,
      vertexMismatches: rows.filter((row) => !row.bitExact && !row.faceMismatch).length,
      outcomeMismatches: 0,
    },
    opsPerVerifiedOutcome: round12(totalOps / verifiedOutcomes),
    economic,
    estimatedCostPerVerifiedOutcome: economic.estimatedCostPerVerifiedOutcome,
    reused: reusedRows.length,
    newlyComputed: computedRows.length,
    stored: rows.filter((row) => row.stored).length,
    rows,
  };
}

export type ArmReport = ReturnType<typeof armReport>;

function histogram(residues: readonly number[]) {
  return RESIDUE_EDGES.slice(0, -1).map((lo, index) => {
    const hi = RESIDUE_EDGES[index + 1]!;
    return { lo, hi, count: residues.filter((value) => value >= lo && value < hi).length };
  });
}

function coldResidueDistribution(tasks: readonly VirtualSiliconV03Task[]) {
  const seen = new Set<string>();
  const residues: number[] = [];
  for (const task of tasks) {
    if (seen.has(task.signature)) continue;
    seen.add(task.signature);
    residues.push(residueOf(step(task.features).state));
  }
  const sorted = [...residues].sort((left, right) => left - right);
  return {
    cold_tasks: sorted.length,
    residues_sorted: sorted,
    histogram: histogram(sorted),
    min: sorted[0] ?? null,
    max: sorted[sorted.length - 1] ?? null,
    sum: sorted.reduce((total, value) => total + value, 0),
  };
}

function assertDistinctResidues(tasksByBin: Readonly<Record<MissRateBinId, readonly VirtualSiliconV03Task[]>>): void {
  const lists = MISS_RATE_BINS.map((bin) => coldResidueDistribution(tasksByBin[bin.id]).residues_sorted.join(","));
  if (new Set(lists).size !== lists.length) {
    throw new Error("face-sum residue multisets are not pairwise distinct");
  }
}

export function preregistrationBody(tasksByBin: Readonly<Record<MissRateBinId, readonly VirtualSiliconV03Task[]>>) {
  const costs = declaredCellCosts();
  const geometry = geometrySummary();
  assertSkipTable();
  assertDistinctResidues(tasksByBin);
  return {
    format: "virtual-silicon-v0.3-preregistration",
    milestone: "V0.3",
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
    reserved_seed_rule: "A fresh seed is rejected when its decimal digits occur anywhere under fixtures/ or scripts/ outside this pre-registration and its result fixture, or when it is a seed already used by an earlier experiment. Those earlier integers are not copied into this document.",
    same_recovery_rule_as_v0_2: true,
    recovery_rule: RECOVERY_RULE,
    hit_rule: HIT_RULE,
    scope_rule: SCOPE_RULE,
    residue_rule: RESIDUE_RULE,
    residue_histogram_edges: [...RESIDUE_EDGES],
    hardware_gate_rule: HARDWARE_GATE_RULE,
    pnr_disclosure: PNR_DISCLOSURE,
    energy_estimates: ENERGY_ESTIMATES,
    rtl_sim_feature_grid: [...RTL_SIM_FEATURE_GRID],
    scope: {
      horizontal_expansion: false,
      single_mechanism: "4D-SCP STUB face-sum skip-and-recovery on memory misses",
      varied_factors: ["miss rate", "face-sum residue distribution"],
      new_architectural_levels: false,
      new_cell_types: false,
      new_memory_systems: false,
    },
    cell: {
      modulus: 65536,
      vertex_steps: 8,
      face_steps: 4,
      state: "S_i is four integers produced by this task. It is not a running accumulator across tasks.",
      costs,
      same_cell_as_v0: true,
      same_barrier_node_path_as_v0: true,
    },
    geometry,
    skipped_face_updates: SKIPPED_FACE_UPDATES.map((row) => ({
      face: row.face,
      vertices: [...row.vertices],
      opposite: row.opposite,
      name: row.name,
    })),
    economic_proxy: {
      label: PROXY_PRICE_LABEL,
      softwareOpUnitCost: SOFTWARE_OP_UNIT_COST,
      memoryOpUnitCost: MEMORY_OP_UNIT_COST,
      formula: ECONOMIC_PROXY_FORMULA,
      market_price: false,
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
    bins: MISS_RATE_BINS.map((bin) => {
      const tasks = tasksByBin[bin.id];
      const cold = bin.seeds.length * UNIQUES_PER_SEED;
      return {
        id: bin.id,
        label: bin.label,
        seeds: [...bin.seeds],
        full_passes: bin.fullPasses,
        extra_repeats: bin.extraRepeats,
        uniques_per_seed: UNIQUES_PER_SEED,
        miss_rate_min_numerator: bin.missRateMinNumerator,
        miss_rate_min_denominator: bin.missRateMinDenominator,
        miss_rate_max_numerator: bin.missRateMaxNumerator,
        miss_rate_max_denominator: bin.missRateMaxDenominator,
        scheduled_tasks: tasks.length,
        scheduled_cold_tasks: cold,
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
    }),
  };
}

export function sealVirtualSiliconV03Preregistration(): {
  readonly text: string;
  readonly hash: string;
  readonly fileSha256: string;
  readonly tasksByBin: Readonly<Record<MissRateBinId, readonly VirtualSiliconV03Task[]>>;
} {
  const tasksByBin = buildVirtualSiliconV03Tasks();
  const source = preregistrationBody(tasksByBin);
  const prereg = seal(source, "preregistrationHash");
  if (sha256Text(stableJson(source)) !== prereg.hash) throw new Error("preregistration hash drifted before the run");
  if (prereg.text.includes("\"totalOps\"") || prereg.text.includes("\"leverageGvsB\"") || prereg.text.includes("\"verdict\"")) {
    throw new Error("preregistration contains a measured result field");
  }
  return { text: prereg.text, hash: prereg.hash, fileSha256: sha256Text(prereg.text), tasksByBin };
}

function publicArm(report: ArmReport) {
  const { rows, ...summary } = report;
  void rows;
  return summary;
}

function addArms(reports: readonly ArmReport[]) {
  const base = reports[0]!;
  const keys = [
    "totalOps",
    "computeOps",
    "vertexOps",
    "faceOps",
    "outcomeOps",
    "edgeMessages",
    "communicationOps",
    "memoryStoreOps",
    "memoryRetrieveOps",
    "memoryVerifyOps",
    "barrierLoopOps",
    "scpStubOps",
    "scpStubOpsOnReusedTasks",
    "recoveryOps",
    "recoveryOpsOnReusedTasks",
    "computationsAvoided",
    "reused",
    "newlyComputed",
    "stored",
  ] as const;
  return keys.reduce((summed, key) => {
    summed[key] = reports.reduce((total, report) => total + report[key], 0);
    return summed;
  }, { id: base.id, label: base.label, tasks: reports.reduce((total, report) => total + report.correctness.totalTasks, 0) } as Record<string, number | string>);
}

export type HardwareCompanion = {
  readonly format: "virtual-silicon-v0.3-rtl";
  readonly milestone: "V0.3";
  readonly preregistrationHash: string;
  readonly software_verdict: "MET" | "NOT MET";
  readonly gate_status: "MEASURED" | "INSUFFICIENT_EVIDENCE";
  readonly reason: string | null;
  readonly disclosure: typeof PNR_DISCLOSURE;
  readonly power: "needs real board";
  readonly physical_chip_claim: false;
  readonly acquisition_gate: "LOCKED, 0 of 5";
  readonly rtl_generated: boolean;
  readonly rtl_path: string | null;
  readonly tb_path: string | null;
  readonly target: {
    readonly device: "LFE5UM-45F";
    readonly device_flag: "--um-45k";
    readonly package: "CABGA381";
    readonly router: "router2";
    readonly freq_arg_mhz: 100;
  } | null;
  readonly tools: { readonly yosys: string | null; readonly nextpnr_ecp5: string | null; readonly iverilog: string | null };
  readonly place_and_route: {
    readonly chosen_seed: number;
    readonly fmax_mhz: number;
    readonly lut_trellis_comb: number;
    readonly ff_trellis_ff: number;
    readonly bram_dp16kd: number;
    readonly seeds: readonly { readonly seed: number; readonly fmax_mhz: number; readonly lut_trellis_comb: number; readonly ff_trellis_ff: number; readonly bram_dp16kd: number }[];
  } | null;
  readonly rtl_simulation: { readonly mismatches: number; readonly vectors: number } | null;
  readonly replay_command: typeof V03_REPLAY_COMMAND;
};

export function parseHardwareCompanion(text: string, preregHash: string, softwareVerdict: "MET" | "NOT MET"): HardwareCompanion {
  if (stableJson(JSON.parse(text)) !== text) throw new Error("hardware companion is not canonical JSON");
  const companion = JSON.parse(text) as HardwareCompanion;
  if (companion.format !== "virtual-silicon-v0.3-rtl") throw new Error("hardware companion format drifted");
  if (companion.preregistrationHash !== preregHash) throw new Error("hardware companion preregistration hash drifted");
  if (companion.software_verdict !== softwareVerdict) throw new Error("hardware companion software verdict drifted");
  if (companion.disclosure !== PNR_DISCLOSURE) throw new Error("hardware companion disclosure drifted");
  if (companion.power !== "needs real board" || companion.physical_chip_claim !== false) throw new Error("hardware companion claim drifted");
  if (companion.acquisition_gate !== "LOCKED, 0 of 5") throw new Error("hardware companion acquisition gate drifted");
  if (softwareVerdict !== "MET") {
    if (companion.gate_status !== "INSUFFICIENT_EVIDENCE" || companion.place_and_route !== null || companion.rtl_generated !== false) {
      throw new Error("a software NOT MET result must leave the hardware gate at INSUFFICIENT_EVIDENCE");
    }
  }
  if (companion.gate_status === "MEASURED") {
    if (softwareVerdict !== "MET" || companion.rtl_generated !== true || companion.place_and_route === null) {
      throw new Error("a measured hardware gate requires a MET software verdict and a place-and-route record");
    }
    const pnr = companion.place_and_route;
    if (!Number.isInteger(pnr.lut_trellis_comb) || !Number.isInteger(pnr.ff_trellis_ff) || !Number.isInteger(pnr.bram_dp16kd)) {
      throw new Error("place-and-route counts must be integers");
    }
    if (!Number.isFinite(pnr.fmax_mhz) || pnr.fmax_mhz <= 0) throw new Error("post-route Fmax is not a positive finite number");
  }
  if (companion.gate_status === "INSUFFICIENT_EVIDENCE" && companion.place_and_route !== null) {
    throw new Error("INSUFFICIENT_EVIDENCE must not carry place-and-route numbers");
  }
  return companion;
}

function runRecordedBins(tasksByBin: Readonly<Record<MissRateBinId, readonly VirtualSiliconV03Task[]>>) {
  return MISS_RATE_BINS.map((bin) => {
    const tasks = tasksByBin[bin.id];
    const baselineRun = runArm(tasks, ARM_LIST[0], null);
    const armBRun = runArm(tasks, ARM_LIST[1], baselineRun.references);
    const armGRun = runArm(tasks, ARM_LIST[2], baselineRun.references);
    const reports = [
      armReport(baselineRun.rows, ARM_LIST[0]),
      armReport(armBRun.rows, ARM_LIST[1]),
      armReport(armGRun.rows, ARM_LIST[2]),
    ];
    const baseline = reports[0]!;
    const armB = reports[1]!;
    const armG = reports[2]!;
    const cold = new Set(tasks.map((task) => task.signature)).size;
    const misses = armG.newlyComputed;
    if (!missRateInDeclaredRange(misses, tasks.length, bin)) throw new Error(`${bin.id} measured miss rate left the declared range`);
    const bitExactAll = reports.every((report) => report.correctness.bitExactMatches === tasks.length && report.correctness.faceMismatches === 0);
    const probesAll = reports.every((report) => report.correctness.probesRejected === tasks.length);
    const decision = decideVerdict({
      tasks: tasks.length,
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
    if (decision.leverageGvsB === null || decision.verdict === "INSUFFICIENT_EVIDENCE") {
      throw new Error(`${bin.id} produced counts that cannot evaluate the pre-registered formula`);
    }
    const residue = coldResidueDistribution(tasks);
    return {
      id: bin.id,
      label: bin.label,
      seeds: [...bin.seeds],
      tasks: tasks.length,
      cold_tasks: cold,
      repeat_tasks: tasks.length - cold,
      misses,
      hits: tasks.length - misses,
      miss_rate: round12(misses / tasks.length),
      miss_rate_fraction: `${misses}/${tasks.length}`,
      residue_distribution: residue,
      leverageGvsB: decision.leverageGvsB,
      g_beats_b: decision.gBeatsB,
      avoided_increases: decision.avoidedIncreases,
      computationsAvoided_B: armB.computationsAvoided,
      computationsAvoided_G: armG.computationsAvoided,
      verdict: decision.verdict,
      arms: reports.map(publicArm),
      rows: { baseline: baseline.rows, B: armB.rows, G: armG.rows },
      reports,
    };
  });
}

export function previewVirtualSiliconV03(): { readonly preregHash: string; readonly verdict: "MET" | "NOT MET" } {
  const prereg = sealVirtualSiliconV03Preregistration();
  const bins = runRecordedBins(prereg.tasksByBin);
  const failing = bins.filter((bin) => bin.verdict !== "MET");
  return { preregHash: prereg.hash, verdict: failing.length === 0 ? "MET" : "NOT MET" };
}

export function buildVirtualSiliconV03Fixture(companionText: string): {
  text: string;
  hash: string;
  fileSha256: string;
  preregText: string;
  preregHash: string;
  preregFileSha256: string;
} {
  const prereg = sealVirtualSiliconV03Preregistration();
  const demonstration = demonstrateBarrierNode();
  if (Object.values(demonstration).some((value) => value !== true)) throw new Error("BarrierNode v1 contract demonstration failed");
  const binReports = runRecordedBins(prereg.tasksByBin);
  const failing = binReports.filter((bin) => bin.verdict !== "MET").map((bin) => bin.id);
  const overall: Verdict = failing.length === 0 ? "MET" : "NOT MET";
  const companion = parseHardwareCompanion(companionText, prereg.hash, overall);
  const perArm = (id: ArmId) => binReports.map((bin) => bin.reports.find((report) => report.id === id)!);
  const overallArms = ARM_LIST.map((arm) => {
    const reports = perArm(arm.id);
    const summed = addArms(reports);
    const verified = reports.reduce((total, report) => total + report.correctness.verifiedOutcomes, 0);
    const tasks = reports.reduce((total, report) => total + report.correctness.totalTasks, 0);
    if (verified <= 0) throw new Error(`${arm.id} aggregate has no verified outcome`);
    const economic = economicProxy(
      Number(summed.totalOps),
      Number(summed.memoryStoreOps),
      Number(summed.memoryRetrieveOps),
      Number(summed.memoryVerifyOps),
      verified,
    );
    const totalOps = Number(summed.totalOps);
    return {
      ...summed,
      totalOps,
      verifiedOutcomes: verified,
      verifiedRatio: `${verified}/${tasks}`,
      opsPerVerifiedOutcome: round12(totalOps / verified),
      economic,
      estimatedCostPerVerifiedOutcome: economic.estimatedCostPerVerifiedOutcome,
    };
  });
  const overallB = overallArms[1]!;
  const overallG = overallArms[2]!;
  const aggregateLeverage = round12(
    (Number(overallG.verifiedOutcomes) / Number(overallG.totalOps))
    / (Number(overallB.verifiedOutcomes) / Number(overallB.totalOps)),
  );
  const note = [
    `Overall verdict ${overall}.`,
    failing.length === 0 ? "Every pre-declared miss-rate bin is MET." : `Failing bins: ${failing.join(", ")}.`,
    ...binReports.map((bin) => `${bin.id} miss rate ${bin.miss_rate_fraction}, leverageGvsB ${bin.leverageGvsB}, verdict ${bin.verdict}, computationsAvoided B ${bin.computationsAvoided_B} G ${bin.computationsAvoided_G}.`),
    "The 4D-SCP STUB is a bit-exact face-sum skip-and-recovery placeholder, not the RTL 4D-SCP hardware.",
    PNR_DISCLOSURE,
  ].join(" ");
  const body = {
    format: "virtual-silicon-v0.3",
    milestone: "V0.3",
    status: V03_STATUS,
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
      varied_factors: ["miss rate", "face-sum residue distribution"],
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
    preregistration_path: V03_PREREG_PATH,
    fresh_seeds: [...FRESH_SEEDS],
    economic_proxy: {
      label: PROXY_PRICE_LABEL,
      softwareOpUnitCost: SOFTWARE_OP_UNIT_COST,
      memoryOpUnitCost: MEMORY_OP_UNIT_COST,
      formula: ECONOMIC_PROXY_FORMULA,
      market_price: false,
    },
    leverage_formula: LEVERAGE_G_VS_B,
    success_condition: SUCCESS_CONDITION,
    verdict_rule: VERDICT_RULE,
    total_ops_rule: TOTAL_OPS_RULE,
    avoided_rule: AVOIDED_RULE,
    recovery_rule: RECOVERY_RULE,
    hit_rule: HIT_RULE,
    residue_rule: RESIDUE_RULE,
    bins: binReports.map((bin) => ({
      id: bin.id,
      label: bin.label,
      seeds: bin.seeds,
      tasks: bin.tasks,
      cold_tasks: bin.cold_tasks,
      repeat_tasks: bin.repeat_tasks,
      misses: bin.misses,
      hits: bin.hits,
      miss_rate: bin.miss_rate,
      miss_rate_fraction: bin.miss_rate_fraction,
      residue_distribution: bin.residue_distribution,
      leverageGvsB: bin.leverageGvsB,
      g_beats_b: bin.g_beats_b,
      avoided_increases: bin.avoided_increases,
      computationsAvoided_B: bin.computationsAvoided_B,
      computationsAvoided_G: bin.computationsAvoided_G,
      verdict: bin.verdict,
      arms: bin.arms,
    })),
    rows: Object.fromEntries(binReports.map((bin) => [bin.id, bin.rows])),
    aggregate: {
      note: "Sum of the independent bins. This ratio does not override a failing bin.",
      leverageGvsB: aggregateLeverage,
      arms: overallArms,
    },
    failing_bins: failing,
    verdict: overall,
    interpretation: note,
    scp_stub: {
      label: SCP_STUB_LABEL,
      kind: SCP_STUB_KIND,
      is_rtl_hardware: false,
      wired_to_production: false,
      ops_per_memory_miss: SCP_STUB_MISS_OPS,
      recovery_ops_per_memory_miss: RECOVERY_OPS,
      skipped_face_ops_per_memory_miss: skippedFaceOps(),
    },
    hardware_companion_path: V03_RTL_PATH,
    hardware_companion_file_sha256: sha256Text(companionText),
    hardware_translation_gate: companion,
    system_model: identityFrom(demonstration),
    barrier_contract_demonstration: demonstration,
    replay: {
      command: V03_REPLAY_COMMAND,
      check: V03_CHECK_COMMAND,
      fixture: V03_FIXTURE_PATH,
      preregistration: V03_PREREG_PATH,
      hardware_companion: V03_RTL_PATH,
    },
    software_host_timing: { stored: false },
    hash_note: "fixture_sha256 is the SHA-256 of the canonical JSON body with that field removed. preregistrationHash was sealed before Baseline, Arm B, and Arm G ran.",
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

function identityFrom(demonstration: ReturnType<typeof demonstrateBarrierNode>) {
  void demonstration;
  return readOnlySystemIdentity();
}
