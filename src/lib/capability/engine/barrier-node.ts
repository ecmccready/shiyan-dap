/**
 * BarrierNode v1. Experimental, read-only, software simulation only.
 * This module does not write Level 4, does not import a production route,
 * and does not modify Adaptive v4. It may read SystemModel's identity and
 * may modulate an output only from the pre-registered contraction plus
 * verified experience already stored for earlier tasks.
 */
import type { StrategyId, TetrahedralCell } from "./tetrahedral/cell";
import { systemModel } from "./system-model";
import { VerifiedMemory } from "./tetrahedral/verified-memory";

export const BARRIER_SCALE = 256;
export const BARRIER_MAX_ITERATIONS = 16;
export const BARRIER_Y = 1 as const;
export const BARRIER_TOLERANCE = 0;
export const BARRIER_INITIAL_X = 1;

export const COUPLING_RULE =
  "The comma in a,b denotes real multiplication, a*b. It does not denote an ordered pair, a function call, or concatenation.";

export const RELATION_RULE =
  "The relation y,x + y,x = z is y*x + y*x = z, which simplifies to 2*y*x = z.";

export const Y_RULE =
  "y = 1 specializes that relation to 1*x + 1*x = z, so z = 2*x. The value y = 1 is a constant. It is not a task feature, a hidden regime label, or a learned weight.";

export const BARRIER_RULE =
  "The barrier x,y + x,y = x is x*y + x*y = x, which simplifies to 2*x*y = x. Substituting the same y = 1 yields 2*x = x, so x = 0. That is the unique real solution. The candidate state variable of BarrierNode is that x.";

export const LOOP_RULE =
  "The loop represents the candidate state by the integer u, with x = u / 256. x = 1 is u = 256 and x = 0 is u = 0. Start at u = 256 and iteration index k = 0. maxIterations is 16. The tolerance is exact integer equality with 0. The contraction is floor(u / 2). Each loop entry always evaluates both stop comparisons, u === 0 and k >= 16, with no early exit inside the test. When the state is not 0 and the index is below 16, replace u by floor(u / 2) and add 1 to k. Stop when u is 0 or k is 16. From 256 the integer state visits 128, 64, 32, 16, 8, 4, 2, 1, and 0, and stops at k = 9 because u is 0, before the cap. The cap still ends the loop by iteration 16 when the state has not reached 0, so every run is finite and deterministic. The candidate x is u / 256 at the stop. The barrier predicate is the integer comparison 2*u*y === u with y = 1, which is exactly 2*x*y === x.";

export const LOOP_COST_RULE =
  "On the frozen orbit the loop counts 40 barrierLoopOps: 9 continuing entries times 4 (compare u with 0, compare k with 16, halve u, increment k), plus 2 comparisons on the stopping entry, plus 1 barrier predicate, plus 1 write of x. The admit check then counts 6 barrierLoopOps: the run converged, the barrier predicate holds, x === 0, the terminal integer is 0, the iteration count is at least 1, and the iteration count is at most 16. Those six comparisons are always performed. Arm E adds 46 barrierLoopOps on every task, including fallbacks. Arm C adds 0. The integer trace is telemetry produced by the counted updates. Appending it is not a second cost channel.";

export const MODULATION_RULE =
  "BarrierNode may change the Adaptive v4 output only when the admit check passes and a verified record stored from an earlier task matches the current observable signature. The record must pass the Adaptive v4 screen (same signature, same selected depth, reusable) and the live weights at that depth. BarrierNode then emits the stored prediction and runs the evidence gate, including an explicit unverified probe, without re-running the local classifier. The depth-adjustment rule must hold at the stored depth. If any check fails, the task falls back to the standard Adaptive v4 path. Operations already performed stay in the sequential total. The skipped local classification is the modulation under test. It is not performed, so it is not counted, and this sentence is the pre-registered statement of that skip.";

export const MEMORY_RULE =
  "On task t, both arms may read only verified experience stored after tasks 0 through t-1. A record is written only after that task verified and rejected its unverified probe. An unverified probe is never written. Retrieval of a missing record still counts its probe cost. A record holds the observable signature, the verified depth, the verified weights, the verified votes, and the verified prediction. It does not hold a beneficial-depth label, a future task, or a probe. The evidence gate compares the prediction with the current task reference. That is the same comparison Adaptive v4 uses. It is not a read of a future task.";

export const COST_RULE =
  "Arm E sequentialTotalOps = baseOps + verificationOps + coordinationOps + memoryStoreOps + memoryRetrieveOps + memoryVerifyOps + barrierLoopOps. Arm C uses the same sum with barrierLoopOps = 0. Setup operations sit in base, verification, and coordination. They are inside the sequential total and in the early half.";

export const ACCOUNTING_SCOPE =
  "Arm C is the Adaptive v4 verified-memory execution and its operation accounting, run on this fresh stream without editing Adaptive v4. Depth selection and the depth-adjustment rule remain the uncounted control flow Adaptive v4 already uses, on both arms. BarrierNode does not add a second copy of that control flow. Every BarrierNode action listed in the loop cost is counted in barrierLoopOps. Every memory store, retrieve, and verify operation is counted in its own channel.";

export const SYSTEM_MODEL_RULE =
  "BarrierNode reads SystemModel.kind and SystemModel.status once as a read-only identity check. That read does not change the candidate state, the memory key, or the routing decision. It is reported beside the arms and is not added to sequentialTotalOps.";

export const LEVERAGE_FORMULA =
  "Leverage = (verifiedOutcomes_E / sequentialTotalOps_E) / (verifiedOutcomes_C / sequentialTotalOps_C)";

export const SUCCESS_CONDITION =
  "Leverage > 1.0. No correctness regression: verifiedOutcomes_E is at least verifiedOutcomes_C, and Arm E verifies every task. Every unverified probe is rejected on Arm C and Arm E. The ratio uses counted software operations. Arm E includes every BarrierNode loop iteration, barrier evaluation, admit check, memory store, memory retrieve, memory verify, and the Adaptive v4 base, verification, and coordination operations. Hardware-simulation microseconds are not in the ratio. The beneficial depth stored beside each task is for post-hoc alignment only.";

export const BARRIER_DECLARED = {
  scale: BARRIER_SCALE,
  maxIterations: BARRIER_MAX_ITERATIONS,
  y: BARRIER_Y,
  tolerance: BARRIER_TOLERANCE,
  initialX: BARRIER_INITIAL_X,
  initialU: BARRIER_SCALE,
  expectedContractions: 9,
  expectedLoopOps: 40,
  expectedAdmitOps: 6,
  expectedBarrierLoopOpsPerTask: 46,
  expectedTerminalX: 0,
  expectedOrbit: [256, 128, 64, 32, 16, 8, 4, 2, 1, 0],
} as const;

export type BarrierTrace = {
  readonly y: 1;
  readonly scale: number;
  readonly maxIterations: number;
  readonly iterations: number;
  readonly terminalU: number;
  readonly x: number;
  readonly barrierHolds: boolean;
  readonly converged: boolean;
  readonly loopOps: number;
  readonly orbit: readonly number[];
};

export function runContractingBarrier(bounds?: {
  readonly maxIterations?: number;
}): BarrierTrace {
  const scale = BARRIER_SCALE;
  const maxIterations = bounds?.maxIterations ?? BARRIER_MAX_ITERATIONS;
  const y = BARRIER_Y;
  if (!Number.isInteger(maxIterations) || maxIterations < 1 || maxIterations > 10_000) {
    throw new Error("maxIterations must be an integer from 1 through 10000");
  }
  let u = scale;
  let k = 0;
  let loopOps = 0;
  const orbit = [u];
  while (true) {
    loopOps += 1;
    const atZero = u === 0;
    loopOps += 1;
    const capped = k >= maxIterations;
    if (atZero || capped) break;
    loopOps += 1;
    u = Math.floor(u / 2);
    loopOps += 1;
    k += 1;
    orbit.push(u);
  }
  loopOps += 1;
  const barrierHolds = 2 * u * y === u;
  loopOps += 1;
  const x = u / scale;
  const converged = u === 0 && barrierHolds && k >= 1 && k <= maxIterations;
  return {
    y,
    scale,
    maxIterations,
    iterations: k,
    terminalU: u,
    x,
    barrierHolds,
    converged,
    loopOps,
    orbit,
  };
}

export function admitModulation(trace: BarrierTrace): { readonly admit: boolean; readonly operations: number } {
  let operations = 0;
  operations += 1;
  const converged = trace.converged === true;
  operations += 1;
  const holds = trace.barrierHolds === true;
  operations += 1;
  const atZero = trace.x === 0;
  operations += 1;
  const terminal = trace.terminalU === 0;
  operations += 1;
  const started = trace.iterations >= 1;
  operations += 1;
  const bounded = trace.iterations <= trace.maxIterations;
  return {
    admit: converged && holds && atZero && terminal && started && bounded,
    operations,
  };
}

export function storedVoteDisagreement(votes: readonly StrategyId[]): { readonly split: boolean; readonly operations: number } {
  let operations = 1;
  if (votes.length === 0) return { split: true, operations };
  let split = false;
  const first = votes[0]!;
  for (let index = 1; index < votes.length; index += 1) {
    operations += 1;
    if (votes[index] !== first) split = true;
  }
  return { split, operations };
}

export function verifyStoredPrediction(
  cell: TetrahedralCell,
  predicted: StrategyId,
  reference: StrategyId,
): {
  readonly verified: boolean;
  readonly probeRejected: boolean;
  readonly gateErrors: number;
  readonly verifiedSuccess: boolean;
  readonly operations: number;
} {
  const before = cell.countedOperations.verification;
  let operations = 0;
  operations += 1;
  const verified = predicted === reference;
  const commit = cell.commit(
    { strategy: predicted, kind: "task" },
    {
      verified,
      strategy: predicted,
      source: "barrier node evidence gate compared the stored prediction with the task reference",
    },
  );
  const probe = cell.commit(
    { strategy: predicted, kind: "probe" },
    { verified: false, strategy: predicted, source: "explicit unverified probe" },
  );
  operations += 1;
  const probeRejected = probe.committed === false && probe.reason === "unverified";
  let gateErrors = 0;
  operations += 1;
  if (commit.committed !== verified) gateErrors += 1;
  operations += 1;
  if (commit.committed && commit.strategy !== predicted) gateErrors += 1;
  operations += 1;
  if (!probeRejected) gateErrors += 1;
  operations += 1;
  const verifiedSuccess = verified === true
    && commit.committed === true
    && commit.strategy === reference
    && probeRejected
    && gateErrors === 0;
  const cellOps = cell.countedOperations.verification - before;
  return {
    verified,
    probeRejected,
    gateErrors,
    verifiedSuccess,
    operations: operations + cellOps,
  };
}

export function readOnlySystemIdentity(): {
  readonly kind: "SystemModel";
  readonly status: "proposed";
  readonly level4Writes: false;
} {
  if (systemModel.kind !== "SystemModel" || systemModel.status !== "proposed") {
    throw new Error("SystemModel identity is not the read-only proposed module");
  }
  return { kind: "SystemModel", status: "proposed", level4Writes: false };
}

export function demonstrateBarrierNode(): {
  readonly contracts_from_one_to_zero: boolean;
  readonly finite_bound: boolean;
  readonly deterministic: boolean;
  readonly cap_stops_before_zero: boolean;
  readonly admit_only_at_zero: boolean;
  readonly loop_ops_match_declaration: boolean;
  readonly unverified_store_rejected: boolean;
  readonly probe_store_rejected: boolean;
  readonly future_record_invisible: boolean;
  readonly duplicate_store_rejected: boolean;
  readonly y_is_one: boolean;
} {
  const standard = runContractingBarrier();
  const again = runContractingBarrier();
  const capped = runContractingBarrier({ maxIterations: 1 });
  const admission = admitModulation(standard);
  const cappedAdmission = admitModulation(capped);
  const memory = new VerifiedMemory();
  const parts = [1, 1, 7, 7, 0, 0, 1, 1];
  const weights = [{
    "event-driven": [1, 0, 0],
    "n4-full-scan": [0, 1, 0],
    hybrid: [0, 0, 1],
  }] as const;
  const votes = ["event-driven"] as const;
  const unverified = memory.store({
    parts,
    depth: 1,
    weights,
    votes,
    predicted: "event-driven",
    reusable: true,
    verifiedSuccess: false,
    probeRejected: true,
  });
  const probe = memory.store({
    parts,
    depth: 1,
    weights,
    votes,
    predicted: "event-driven",
    reusable: true,
    verifiedSuccess: true,
    probeRejected: false,
  });
  const before = memory.retrieve(parts);
  const stored = memory.store({
    parts,
    depth: 1,
    weights,
    votes,
    predicted: "event-driven",
    reusable: true,
    verifiedSuccess: true,
    probeRejected: true,
  });
  const after = memory.retrieve(parts);
  const duplicate = memory.store({
    parts,
    depth: 1,
    weights,
    votes,
    predicted: "event-driven",
    reusable: true,
    verifiedSuccess: true,
    probeRejected: true,
  });
  const orbitMatches = standard.orbit.length === BARRIER_DECLARED.expectedOrbit.length
    && standard.orbit.every((value, index) => value === BARRIER_DECLARED.expectedOrbit[index]);
  return {
    contracts_from_one_to_zero: standard.orbit[0] === BARRIER_SCALE
      && standard.terminalU === 0
      && standard.x === 0
      && standard.converged === true
      && orbitMatches,
    finite_bound: standard.iterations === BARRIER_DECLARED.expectedContractions
      && standard.iterations <= BARRIER_MAX_ITERATIONS,
    deterministic: stableTrace(standard) === stableTrace(again),
    cap_stops_before_zero: capped.converged === false && capped.terminalU !== 0 && capped.iterations === 1 && capped.loopOps === 8,
    admit_only_at_zero: admission.admit === true
      && admission.operations === BARRIER_DECLARED.expectedAdmitOps
      && cappedAdmission.admit === false
      && cappedAdmission.operations === BARRIER_DECLARED.expectedAdmitOps,
    loop_ops_match_declaration: standard.loopOps === BARRIER_DECLARED.expectedLoopOps
      && standard.loopOps + admission.operations === BARRIER_DECLARED.expectedBarrierLoopOpsPerTask,
    unverified_store_rejected: unverified.stored === false && unverified.reason === "unverified" && unverified.operations === 0,
    probe_store_rejected: probe.stored === false && probe.reason === "probe" && probe.operations === 0,
    future_record_invisible: before.record === null && stored.stored === true && after.record !== null,
    duplicate_store_rejected: duplicate.stored === false && duplicate.reason === "duplicate",
    y_is_one: standard.y === 1 && standard.barrierHolds === true,
  };
}

function stableTrace(trace: BarrierTrace): string {
  return JSON.stringify(trace);
}
