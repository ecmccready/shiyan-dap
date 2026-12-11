/**
 * ACV-2.2 evidence bundle record for one objective: objective → characterization → execution → verification → economics →
 * governance. Raw repeat timings are included so the independent verifier can recompute every reported number.
 */
import type { DriveObjective } from "../src/lib/acv22/gate";
import { ECONOMIC_PROVENANCE } from "../src/lib/acv22/workspace";

export const LIMITATIONS: readonly string[] = [
  "All costs are measured CPU wall-clock milliseconds on one shared VM in Node; they are not production or customer measurements.",
  "The frozen baseline of each family is its declared reference strategy; savings depend on that declared baseline.",
  "Learning (probe-scale exploration, re-measurement, reuse gates, Virtual Silicon characterization), planning, verification, convergence checks and memory are charged in full.",
  "GPU and TPU are architecture targets with no adapter (NOT_AVAILABLE); Virtual Silicon is a software simulation and energy figures are proxies; 4D-SCP STUB (power: needs real board; acquisition gate LOCKED (0 of 5)); the physical chip is not established.",
  "This is an engineering acceptance record, not a customer savings claim; commitments, spending and production deployment require human sign-off.",
];

export function bundleObjective(o: DriveObjective) {
  const saving = o.baselineMs - o.ledgerTotalMs;
  return {
    stage1Objective: { objectiveId: o.objectiveId, index: o.index, phase: o.phase, objective: o.raw, accepted: o.run.accepted, error: o.run.error },
    stage2Characterization: o.run.executions.map((x) => ({ leafId: x.leafId, family: x.family, domain: x.domain, size: x.size, descriptor: x.descriptor, context: x.context, mode: x.mode, transfer: x.transfer, contextConverged: x.contextConverged })),
    stage3Execution: o.run.executions.map((x) => ({ leafId: x.leafId, probeSize: x.probeSize, probes: x.probes, excluded: x.excluded, chosenArm: x.chosenArm, deliveredArm: x.deliveredArm, deliveredMs: x.deliveredMs, deliveredStatus: x.deliveredStatus, iterations: x.iterations, remeasured: x.remeasured, reuseGate: x.reuseGate, fallback: x.fallback, substrateRequested: x.substrateRequested, substrateExecuted: x.substrateExecuted, refusal: x.refusal, virtualSilicon: x.virtualSilicon })),
    stage4Verification: o.run.executions.map((x, k) => ({ leafId: x.leafId, deliveredHash: x.deliveredHash, certificatePass: x.certificatePass, referenceHash: o.evaluator[k]?.referenceHash, deliveredCorrect: o.evaluator[k]?.deliveredCorrect, repeatHashes: o.evaluator[k]?.repeatHashes, invalidated: x.invalidated, nonConverged: x.nonConverged })),
    stage5Economics: { referenceRepeatsMs: o.evaluator.map((e) => e.armRepeatsMs[e.referenceArm]), armRepeatsMs: o.evaluator.map((e) => e.armRepeatsMs), baselineMs: o.baselineMs, engineCostMs: o.ledgerTotalMs, ledger: o.ledger, savingMs: saving, provenance: ECONOMIC_PROVENANCE },
    stage6Governance: { governance: o.run.governance, contractRoundTripLossless: o.run.contractRoundTripLossless, resultAccepted: o.run.resultAccepted, tamperedContractRejected: o.tamperedContractRejected },
  };
}
