/**
 * AIR-2 runtime: environment-parameterised cycles and the segment runner. The engine side (contract, Strategist,
 * transfer rule, Verifier, Memory Agent) is environment-neutral; every execution goes through a BackendAIR2, which
 * resolves the strategy to its own allocation, and every cost is priced with that backend's own N. AIR-1's
 * ExperienceGraph, ExperimentPlanner, TransferEvaluator, contract builder and durable records and AIR-1A's decision
 * rule are imported unchanged.
 */
import { sha256Text, stableJson } from "../hash";
import { executeAR5, liveWorkersAR5, machineBusySecondsAR5, processCpuSecondsAR5, type AttemptAR5, type PhasesAR5 } from "../agent-runtime/dispatch-ar5";
import { prepareJobsAR5 } from "../agent-runtime/demo-ar5";
import type { JobAR5 } from "../agent-runtime/suite-ar5";
import { conditionKeyAIR1, contractSha256AIR1, validateContractAIR1 } from "./contract-air1";
import { COMPUTE_BOUND_NS_AIR1, computeAdapterAIR1 } from "./compute-adapter-air1";
import { RuntimeExperienceGraphAIR1, RuntimeExperimentPlannerAIR1, RuntimeTransferEvaluatorAIR1, type CellSnapshotAIR1, type ReuseContextAIR1 } from "./modules-air1";
import { sealRecordAIR1, type RunRecordAIR1 } from "./durable-air1";
import { contractForAIR1, instanceKeyAIR1, shuffleAIR1, type PreparedAIR1 } from "./runtime-air1";
import { jobsAIR1, type SegmentAIR1, type SuiteAIR1 } from "./protocol-air1";
import { decideAIR1A, type CostModelAIR1A, type DecisionAIR1A } from "./model-air1a";
import { coreSecondsAIR2, costsOfAIR2, wallOfPhasesAIR2, type BackendAIR2, type CostsAIR2, type EnvIdAIR2 } from "./backend-air2";
import { decideTransferAIR2, type EnvKeyAIR2, type RunningAdapterAIR2, type SourceImportAIR2, type TransferDecisionAIR2 } from "./transfer-air2";

const now = () => process.hrtime.bigint();
const ns = (a: bigint, b: bigint) => Number(b - a);
const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

export type ProcTagAIR2 = "p1" | "p2b" | "p2a" | "probe";
const procNumber: Record<ProcTagAIR2, number> = { p1: 1, p2b: 2, p2a: 4, probe: 9 };

export type TrialAIR2 = {
  readonly env: EnvIdAIR2;
  readonly backend: string;
  readonly proc: ProcTagAIR2;
  readonly segment: SegmentAIR1 | "probe";
  readonly round: number;
  readonly stage: "warmup" | "measured" | "probe";
  readonly job: string;
  readonly instance: string;
  readonly arm: string;
  readonly strategy: string;
  readonly workers: number;
  readonly held: number;
  readonly ok: boolean;
  readonly verified: boolean;
  readonly outputSha256: string | null;
  readonly reference: string;
  readonly phases: PhasesAR5;
  readonly costs: CostsAIR2;
  readonly cost: number;
  readonly wall: number;
  readonly coreSeconds: number;
  readonly attempts: readonly AttemptAR5[];
  readonly workerParts: number;
  readonly liveWorkersAfter: number;
  readonly contractSha256: string | null;
  readonly decision: { readonly action: string; readonly reason: string; readonly memoHit: boolean; readonly cellKey: string | null } | null;
};

/** The environment-neutral contract (no knowledge hash, no baseline cost): the same instance has the same sha256 in every environment. */
export function neutralContractAIR2(job: JobAR5, prepared: PreparedAIR1, segment: SegmentAIR1 | "probe", round: number, preregistrationHash: string, adapterCodeSha256: string) {
  const contract = contractForAIR1(job, prepared, segment, round, { preregistrationHash, adapterCodeSha256, knowledgeSha256: null, baseline: { strategy: null, cost: null, source: "environment-neutral contract (AIR-2): no strategy or cost is part of the workload; each backend measures its own" } }, segment === "development");
  const validation = validateContractAIR1(contract, computeAdapterAIR1.allowedPermissions);
  if (!validation.ok) throw new Error(`contract ${contract.id} rejected: ${validation.errors.join("; ")}`);
  return { contract, sha256: contractSha256AIR1(contract) };
}

async function execOn(backend: BackendAIR2, strategy: string, prepared: PreparedAIR1, reference: string) {
  const allocation = backend.allocationOf(strategy);
  if (!allocation) throw new Error(`backend ${backend.id} cannot express ${strategy}`);
  const exec = await executeAR5(prepared.job.params, prepared.job.seeds, prepared.inputs, allocation, COMPUTE_BOUND_NS_AIR1, reference);
  return { allocation, exec };
}

/** Fixed allocation trial (measurement arm): C_execution + C_verification only. */
export async function fixedTrialAIR2(backend: BackendAIR2, proc: ProcTagAIR2, segment: SegmentAIR1, round: number, stage: "warmup" | "measured", prepared: PreparedAIR1, strategy: string): Promise<TrialAIR2> {
  const { allocation, exec } = await execOn(backend, strategy, prepared, prepared.referenceSha256);
  const phases: PhasesAR5 = { decision: 0, memoryRead: 0, ...exec.phases, memoryWrite: 0 };
  const costs = costsOfAIR2(backend, phases, allocation.held);
  return { env: backend.env, backend: backend.id, proc, segment, round, stage, job: prepared.job.id, instance: instanceKeyAIR1(segment, round, prepared.job.id), arm: strategy, strategy, workers: allocation.workers, held: allocation.held, ok: exec.ok, verified: exec.ok && exec.verified, outputSha256: exec.outputSha256, reference: prepared.referenceSha256, phases, costs, cost: costs.total, wall: wallOfPhasesAIR2(phases), coreSeconds: coreSecondsAIR2(phases, allocation.held), attempts: exec.attempts, workerParts: exec.workerComputeNs.length, liveWorkersAfter: liveWorkersAR5(), contractSha256: null, decision: null };
}

// ---------------------------------------------------------------------------
// No-transfer control: AIR-1's development cycle logic on a backend (learning in Environment B from scratch).

export type ColdDevContextAIR2 = { readonly pid: number; readonly preregistrationHash: string; readonly running: ReuseContextAIR1; graph: RuntimeExperienceGraphAIR1; readonly records: RunRecordAIR1[] };

export async function coldDevCycleAIR2(backend: BackendAIR2, ctx: ColdDevContextAIR2, round: number, stage: "warmup" | "measured", prepared: PreparedAIR1): Promise<TrialAIR2> {
  const job = prepared.job;
  const t0 = now();
  const { contract, sha256: contractSha256 } = neutralContractAIR2(job, prepared, "development", round, ctx.preregistrationHash, ctx.running.adapterCodeSha256);
  const conditions = computeAdapterAIR1.conditionsOf(job.params);
  const transfer = RuntimeTransferEvaluatorAIR1.decide(conditions, ctx.graph, ctx.running, ctx.running);
  const cell = ctx.graph.cell(conditions, contract.candidates.map((c) => c.id));
  const plan = RuntimeExperimentPlannerAIR1.plan(cell, transfer, true, null);
  const t1 = now();
  const { allocation, exec } = await execOn(backend, plan.choice, prepared, contract.oracle.reference);
  const verified = exec.ok && exec.verified && exec.outputSha256 === contract.oracle.reference;
  const t2 = now();
  const phasesNoMem: PhasesAR5 = { decision: ns(t0, t1), memoryRead: 0, ...exec.phases, memoryWrite: 0 };
  const c0 = costsOfAIR2(backend, phasesNoMem, allocation.held);
  let status: RunRecordAIR1["status"] = verified ? "uncertain" : "rejected";
  let reason = "development warmup round: verified but not learned (excluded by the protocol)";
  if (stage === "measured") {
    ctx.graph.observe(cell, plan.choice, c0.execution + c0.verification, verified, () => true);
    const cand = cell.candidates.find((c) => c.id === plan.choice)!;
    if (!verified) { status = "rejected"; reason = "verification failed: rejected for this cell"; }
    else if (cell.retained === plan.choice) { status = "promoted"; reason = `cell ${cell.key} retains ${plan.choice}`; }
    else if (cand.state === "eliminated" || cand.state === "rejected") { status = "rejected"; reason = `${plan.choice} is ${cand.state} in cell ${cell.key}`; }
    else reason = `cell ${cell.key} is ${cell.status}`;
  }
  const record = sealRecordAIR1({
    id: sha256Text(`${contract.id}|cold|1`).slice(0, 16),
    workload: { id: job.id, instance: contract.id, family: job.params.kind, fingerprint: contract.input.fingerprint, contractSha256, conditions, segment: "development", round },
    strategy: { id: plan.choice, mode: plan.mode, why: plan.why, transfer: `${transfer.action}: ${transfer.reason}` },
    predicted: { cost: null, source: "development (learning)" },
    actual: { cost: c0.total, wallSeconds: wallOfPhasesAIR2(phasesNoMem), outputSha256: exec.outputSha256 },
    verification: { checked: true, verified, oracle: contract.oracle.reference },
    cost: { execution: c0.execution, planning: c0.planning, verification: c0.verification, memory: (ns(t2, now()) * backend.price(1)) / 1e9, learning: stage === "measured" ? c0.total : 0 },
    provenance: { process: 1, pid: ctx.pid, preregistrationHash: ctx.preregistrationHash, adapterCodeSha256: ctx.running.adapterCodeSha256, referenceSha256: prepared.referenceSha256 },
    status, statusReason: `[${backend.id}] ${reason}`,
    reuseConditions: status === "promoted" ? { conditionKey: cell.key, context: ctx.running, requires: "exact condition key and Environment B reuse context (AIR-2 environment fingerprint) match; the cell stays RETAINED" } : null,
  });
  ctx.records.push(record);
  const phases: PhasesAR5 = { ...phasesNoMem, memoryWrite: ns(t2, now()) };
  const costs = costsOfAIR2(backend, phases, allocation.held);
  return { env: backend.env, backend: backend.id, proc: "p1", segment: "development", round, stage, job: job.id, instance: contract.id, arm: "cold", strategy: plan.choice, workers: allocation.workers, held: allocation.held, ok: exec.ok, verified, outputSha256: exec.outputSha256, reference: prepared.referenceSha256, phases, costs, cost: costs.total, wall: wallOfPhasesAIR2(phases), coreSeconds: coreSecondsAIR2(phases, allocation.held), attempts: exec.attempts, workerParts: exec.workerComputeNs.length, liveWorkersAfter: liveWorkersAR5(), contractSha256, decision: { action: plan.mode, reason: plan.why, memoHit: false, cellKey: cell.key } };
}

// ---------------------------------------------------------------------------
// Held-out adaptive arms (learning disabled): the transferred arm, the no-transfer control, and AIR-1A's runtime (Environment A).

export type HeldDeciderAIR2 = { readonly arm: string; decide(job: JobAR5): { action: string; strategy: string; reason: string; cellKey: string | null }; readonly memo: Map<string, { action: string; strategy: string; reason: string; cellKey: string | null }> };

export function transferDeciderAIR2(imp: SourceImportAIR2 | null, running: RunningAdapterAIR2, target: { backend: BackendAIR2; env: EnvKeyAIR2 }, defaultStrategy: string, revoked: Set<string>): HeldDeciderAIR2 & { readonly decisions: Map<string, TransferDecisionAIR2> } {
  const decisions = new Map<string, TransferDecisionAIR2>();
  return { arm: "transfer", memo: new Map(), decisions, decide(job) { const d = decideTransferAIR2(job.params, imp, running, target, defaultStrategy, revoked); decisions.set(job.id, d); return { action: d.action, strategy: d.strategy, reason: d.reason, cellKey: d.cellKey }; } };
}
export function air1aDeciderAIR2(arm: string, cells: readonly CellSnapshotAIR1[], model: CostModelAIR1A | null, stored: ReuseContextAIR1 | null, running: ReuseContextAIR1, defaultStrategy: string): HeldDeciderAIR2 {
  const graph = RuntimeExperienceGraphAIR1.fromSnapshot(cells);
  return { arm, memo: new Map(), decide(job) { const d: DecisionAIR1A = decideAIR1A(job.params, computeAdapterAIR1.conditionsOf(job.params), graph, cells, model, stored, running, defaultStrategy); return { action: d.action, strategy: d.strategy, reason: d.reason, cellKey: d.cellKey }; } };
}

export type HeldContextAIR2 = { readonly pid: number; readonly proc: ProcTagAIR2; readonly preregistrationHash: string; readonly adapterCodeSha256: string; readonly records: RunRecordAIR1[]; readonly onUnverified?: (arm: string, cellKey: string | null) => void };

export async function heldAdaptiveCycleAIR2(backend: BackendAIR2, ctx: HeldContextAIR2, decider: HeldDeciderAIR2, segment: SegmentAIR1 | "probe", round: number, stage: TrialAIR2["stage"], prepared: PreparedAIR1, referenceOverride: string | null = null): Promise<TrialAIR2> {
  const job = prepared.job;
  const t0 = now();
  const { contract, sha256: contractSha256 } = neutralContractAIR2(job, prepared, segment, round, ctx.preregistrationHash, ctx.adapterCodeSha256);
  const reference = referenceOverride ?? contract.oracle.reference;
  const memoKey = stableJson(job.params);
  let d = decider.memo.get(memoKey);
  const memoHit = !!d;
  if (!d) { d = decider.decide(job); decider.memo.set(memoKey, d); }
  const t1 = now();
  const { allocation, exec } = await execOn(backend, d.strategy, prepared, reference);
  const verified = exec.ok && exec.verified && exec.outputSha256 === reference;
  if (!verified && ctx.onUnverified) { ctx.onUnverified(decider.arm, d.cellKey); decider.memo.clear(); }
  const t2 = now();
  const phasesNoMem: PhasesAR5 = { decision: ns(t0, t1), memoryRead: 0, ...exec.phases, memoryWrite: 0 };
  const c0 = costsOfAIR2(backend, phasesNoMem, allocation.held);
  const record = sealRecordAIR1({
    id: sha256Text(`${contract.id}|${decider.arm}|${ctx.proc}`).slice(0, 16),
    workload: { id: job.id, instance: contract.id, family: job.params.kind, fingerprint: contract.input.fingerprint, contractSha256, conditions: computeAdapterAIR1.conditionsOf(job.params), segment: segment === "probe" ? "probe" : segment, round },
    strategy: { id: d.strategy, mode: `${decider.arm}:${d.action.toLowerCase()}`, why: d.reason, transfer: `${d.action}: ${d.reason}` },
    predicted: { cost: null, source: "no cost prediction is carried across environments (AIR-2 transfers verified rankings, not costs)" },
    actual: { cost: c0.total, wallSeconds: wallOfPhasesAIR2(phasesNoMem), outputSha256: exec.outputSha256 },
    verification: { checked: true, verified, oracle: reference },
    cost: { execution: c0.execution, planning: c0.planning, verification: c0.verification, memory: (ns(t2, now()) * backend.price(1)) / 1e9, learning: 0 },
    provenance: { process: procNumber[ctx.proc], pid: ctx.pid, preregistrationHash: ctx.preregistrationHash, adapterCodeSha256: ctx.adapterCodeSha256, referenceSha256: prepared.referenceSha256 },
    status: verified ? "uncertain" : "rejected", statusReason: `[${backend.id}] ${verified ? "held-out evaluation only: verified, recorded, never admitted for reuse" : "verification failed"}`, reuseConditions: null,
  });
  ctx.records.push(record);
  const phases: PhasesAR5 = { ...phasesNoMem, memoryWrite: ns(t2, now()) };
  const costs = costsOfAIR2(backend, phases, allocation.held);
  return { env: backend.env, backend: backend.id, proc: ctx.proc, segment, round, stage, job: job.id, instance: contract.id, arm: decider.arm, strategy: d.strategy, workers: allocation.workers, held: allocation.held, ok: exec.ok, verified, outputSha256: exec.outputSha256, reference, phases, costs, cost: costs.total, wall: wallOfPhasesAIR2(phases), coreSeconds: coreSecondsAIR2(phases, allocation.held), attempts: exec.attempts, workerParts: exec.workerComputeNs.length, liveWorkersAfter: liveWorkersAR5(), contractSha256, decision: { action: d.action, reason: d.reason, memoHit, cellKey: d.cellKey } };
}

// ---------------------------------------------------------------------------
// Segment runner.

export type RoundAIR2 = { readonly env: EnvIdAIR2; readonly proc: ProcTagAIR2; readonly segment: SegmentAIR1; readonly round: number; readonly stage: "warmup" | "measured"; readonly preparationSeconds: number; readonly wallSeconds: number; readonly machineBusySeconds: number; readonly processCpuSeconds: number; readonly foreignCores: number; readonly persist: { readonly ns: number; readonly cost: number; readonly bytes: number; readonly hash: string; readonly records: number } | null };

export const globalRoundAIR2 = (env: EnvIdAIR2, segment: SegmentAIR1, round: number) => (segment === "development" ? round : (env === "B" ? 1000 : 2000) + round);

export async function runSegmentAIR2(o: {
  backend: BackendAIR2; proc: ProcTagAIR2; suite: SuiteAIR1; segment: SegmentAIR1; arms: readonly string[];
  cycle: (arm: string, prepared: PreparedAIR1, round: number, stage: "warmup" | "measured") => Promise<TrialAIR2>;
  persist: ((round: number, newRecords: readonly RunRecordAIR1[]) => { bytes: number; hash: string; records: number }) | null;
  records: RunRecordAIR1[]; log: (line: string) => void; references: Record<string, string>; contracts: Record<string, string>; preregistrationHash: string; adapterCodeSha256: string;
}): Promise<{ trials: TrialAIR2[]; rounds: RoundAIR2[] }> {
  const rounds = o.segment === "development" ? o.suite.devRounds : o.suite.heldRounds;
  const trials: TrialAIR2[] = [];
  const out: RoundAIR2[] = [];
  for (let r = 0; r <= rounds; r += 1) {
    const stage = r === 0 ? "warmup" : "measured";
    const tp = now();
    const prepared = prepareJobsAR5(jobsAIR1(o.suite, o.segment, r));
    for (const p of prepared) {
      const key = instanceKeyAIR1(o.segment, r, p.job.id);
      o.references[key] = p.referenceSha256;
      o.contracts[key] = neutralContractAIR2(p.job, p, o.segment, r, o.preregistrationHash, o.adapterCodeSha256).sha256;
    }
    const preparationSeconds = ns(tp, now()) / 1e9;
    const order = shuffleAIR1(Array.from({ length: prepared.length }, (_, j) => o.arms.map((arm) => ({ j, arm }))).flat(), o.suite.orderSeed + globalRoundAIR2(o.backend.env, o.segment, r));
    const before = o.records.length;
    const busy0 = machineBusySecondsAR5();
    const cpu0 = processCpuSecondsAR5();
    const w0 = now();
    for (const { j, arm } of order) {
      const t = await o.cycle(arm, prepared[j]!, r, stage);
      if (t.liveWorkersAfter !== 0) throw new Error(`live workers after trial ${t.instance} ${arm}`);
      trials.push(t);
      await tick();
    }
    const wallSeconds = ns(w0, now()) / 1e9;
    const machineBusySeconds = machineBusySecondsAR5() - busy0;
    const processCpuSeconds = processCpuSecondsAR5() - cpu0;
    let persist: RoundAIR2["persist"] = null;
    if (o.persist) {
      const pt0 = now();
      const pr = o.persist(r, o.records.slice(before));
      const pns = ns(pt0, now());
      persist = { ns: pns, cost: (pns * o.backend.price(1)) / 1e9, bytes: pr.bytes, hash: pr.hash, records: pr.records };
    }
    const round: RoundAIR2 = { env: o.backend.env, proc: o.proc, segment: o.segment, round: r, stage, preparationSeconds, wallSeconds, machineBusySeconds, processCpuSeconds, foreignCores: Math.max(0, machineBusySeconds - processCpuSeconds) / wallSeconds, persist };
    out.push(round);
    o.log(`${o.proc} env ${o.backend.env} ${o.segment} round ${r} (${stage}) prep ${preparationSeconds.toFixed(1)} s, trials ${wallSeconds.toFixed(1)} s, foreign ${round.foreignCores.toFixed(2)} cores${persist ? `, persist ${(persist.ns / 1e6).toFixed(1)} ms` : ""}`);
  }
  return { trials, rounds: out };
}

export const conditionKeyOfAIR2 = (job: JobAR5) => conditionKeyAIR1(computeAdapterAIR1.conditionsOf(job.params));
