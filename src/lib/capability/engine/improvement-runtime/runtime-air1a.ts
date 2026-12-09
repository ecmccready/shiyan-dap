/**
 * AIR-1A runtime: the held-out (frozen-knowledge) cycle with the amended Strategist, and a segment runner that takes the
 * cycle as a parameter and persists through an append-only, checksummed, hash-chained journal. The five agents and
 * every timing/charging rule are AIR-1's (imported unchanged); development (P1) runs AIR-1's own runSegmentAIR1.
 */
import { appendFileSync, writeFileSync } from "node:fs";
import { sha256Text, stableJson } from "../hash";
import { ALLOCATIONS_AR5, executeAR5, liveWorkersAR5, machineBusySecondsAR5, priceAR5, processCpuSecondsAR5, wallOfPhasesAR5, type AllocationIdAR5, type PhasesAR5 } from "../agent-runtime/dispatch-ar5";
import { prepareJobsAR5 } from "../agent-runtime/demo-ar5";
import { conditionKeyAIR1, contractSha256AIR1, validateContractAIR1 } from "./contract-air1";
import { computeAdapterAIR1 } from "./compute-adapter-air1";
import { RuntimeCounterfactualEngineAIR1, RuntimeSystemModelAIR1, boundsAIR1, type CellSnapshotAIR1, type ReuseContextAIR1, type RuntimeExperienceGraphAIR1 } from "./modules-air1";
import { sealRecordAIR1, type RunRecordAIR1 } from "./durable-air1";
import { FIXED_STRATEGIES_AIR1, jobsAIR1, type SegmentAIR1, type SuiteAIR1 } from "./protocol-air1";
import type { JobSpecAR5 } from "../agent-runtime/suite-ar5";
import { contractForAIR1, costsOfAIR1, type CycleContextAIR1, fixedTrialAIR1, instanceKeyAIR1, orderAIR1, type PreparedAIR1, type RoundAIR1, type TraceAIR1, type TrialAIR1 } from "./runtime-air1";
import { decideAIR1A, type CostModelAIR1A, type DecisionAIR1A } from "./model-air1a";

const now = () => process.hrtime.bigint();
const ns = (a: bigint, b: bigint) => Number(b - a);
const P1 = priceAR5(1);
const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

export type TraceAIR1A = TraceAIR1 & { readonly air1a: { readonly action: DecisionAIR1A["action"]; readonly strategy: string; readonly reason: string; readonly memoHit: boolean; readonly predicted: Readonly<Record<string, number | null>> | null } };
export type TrialAIR1A = Omit<TrialAIR1, "trace"> & { readonly trace: TraceAIR1A | TraceAIR1 | null };

export type HeldContextAIR1A = {
  readonly pid: number;
  readonly preregistrationHash: string;
  readonly running: ReuseContextAIR1;
  readonly stored: ReuseContextAIR1 | null;
  readonly graph: RuntimeExperienceGraphAIR1 | null;
  readonly cells: readonly CellSnapshotAIR1[];
  readonly model: CostModelAIR1A | null;
  readonly defaultStrategy: AllocationIdAR5;
  readonly knowledgeSha256: string | null;
  readonly records: RunRecordAIR1[];
  readonly memo: Map<string, DecisionAIR1A>;
};

/** One adaptive cycle on a held-out instance (learning disabled). */
export async function heldCycleAIR1A(ctx: HeldContextAIR1A, round: number, stage: "warmup" | "measured", prepared: PreparedAIR1): Promise<TrialAIR1A> {
  const job = prepared.job;
  // Profiler (contract, G1 validation, SystemModel state, baseline)
  const t0 = now();
  const conditions = computeAdapterAIR1.conditionsOf(job.params);
  const key = conditionKeyAIR1(conditions);
  const knownCell = ctx.graph?.cells.get(key) ?? null;
  const baseCost = knownCell?.candidates.find((c) => c.id === ctx.defaultStrategy)?.costs;
  const baseline = { strategy: ctx.defaultStrategy, cost: baseCost && baseCost.length ? baseCost.reduce((s, x) => s + x, 0) / baseCost.length : null, source: "declared default strategy (lowest development J); cost = its verified development mean in this cell, if any" };
  const contract = contractForAIR1(job, prepared, "held-out", round, { preregistrationHash: ctx.preregistrationHash, adapterCodeSha256: ctx.running.adapterCodeSha256, knowledgeSha256: ctx.knowledgeSha256, baseline }, false);
  const validation = validateContractAIR1(contract, computeAdapterAIR1.allowedPermissions);
  if (!validation.ok) throw new Error(`contract ${contract.id} rejected: ${validation.errors.join("; ")}`);
  const state = RuntimeSystemModelAIR1.state(contract, computeAdapterAIR1);
  const contractSha256 = contractSha256AIR1(contract);
  // Strategist (memoised per workload specification; the knowledge is frozen)
  const memoKey = stableJson(job.params);
  let d = ctx.memo.get(memoKey);
  const memoHit = !!d;
  if (!d) { d = decideAIR1A(job.params, conditions, ctx.graph, ctx.cells, ctx.model, ctx.stored, ctx.running, ctx.defaultStrategy); ctx.memo.set(memoKey, d); }
  const candidateIds = contract.candidates.map((c) => c.id);
  const estimates = RuntimeCounterfactualEngineAIR1.estimate(knownCell, candidateIds, ctx.defaultStrategy);
  const choice = d.strategy as AllocationIdAR5;
  const predicted = d.prediction ? d.prediction.costs[choice as "inline"] ?? null : estimates.find((e) => e.id === choice)?.predictedCost ?? null;
  const t1 = now();
  // Executor + Verifier
  const allocation = ALLOCATIONS_AR5.find((a) => a.id === choice)!;
  const exec = await executeAR5(job.params, job.seeds, prepared.inputs, allocation, contract.constraints.timeBoundNs, contract.oracle.reference);
  const verified = exec.ok && exec.verified && exec.outputSha256 === contract.oracle.reference;
  // Memory Agent (record only; learning disabled on held-out)
  const t2 = now();
  const phasesNoMem: PhasesAR5 = { decision: ns(t0, t1), memoryRead: 0, ...exec.phases, memoryWrite: 0 };
  const c0 = costsOfAIR1(phasesNoMem, allocation.held);
  const status: RunRecordAIR1["status"] = verified ? "uncertain" : "rejected";
  const reason = verified ? `held-out evaluation only (${d.action}): verified, recorded, never admitted for reuse (learning disabled on held-out)` : "held-out evaluation: verification failed";
  const recordId = sha256Text(`${contract.id}|2`).slice(0, 16);
  const record = sealRecordAIR1({
    id: recordId,
    workload: { id: job.id, instance: contract.id, family: job.params.kind, fingerprint: contract.input.fingerprint, contractSha256, conditions, segment: "held-out", round },
    strategy: { id: choice, mode: d.action.toLowerCase(), why: d.reason, transfer: `${d.action}: ${d.reason}` },
    predicted: { cost: predicted, source: d.action === "TRANSFER" ? "conditional cost model prediction (development evidence only)" : predicted === null ? "no verified estimate for this strategy in this cell" : "verified development mean of this strategy in this cell (C_execution + C_verification)" },
    actual: { cost: c0.total, wallSeconds: wallOfPhasesAR5(phasesNoMem), outputSha256: exec.outputSha256 },
    verification: { checked: true, verified, oracle: contract.oracle.reference },
    cost: { execution: c0.execution, planning: c0.planning, verification: c0.verification, memory: (ns(t2, now()) * P1) / 1e9, learning: 0 },
    provenance: { process: 2, pid: ctx.pid, preregistrationHash: ctx.preregistrationHash, adapterCodeSha256: ctx.running.adapterCodeSha256, referenceSha256: prepared.referenceSha256 },
    status, statusReason: reason, reuseConditions: null,
  });
  ctx.records.push(record);
  const t3 = now();
  const phases: PhasesAR5 = { ...phasesNoMem, memoryWrite: ns(t2, t3) };
  const c = costsOfAIR1(phases, allocation.held);
  const trace: TraceAIR1A = {
    profiler: { contractSha256, valid: true, errors: [], conditionKey: key, features: state.x_t.features, baseline: contract.baseline },
    strategist: { transfer: d.base, estimates, mode: d.action === "REUSE" ? "exploit" : "default", choice, why: d.reason, ranked: [] },
    executor: { allocation: choice, attempts: exec.attempts.length, ok: exec.ok },
    verifier: { checked: true, verified, outputSha256: exec.outputSha256, reference: contract.oracle.reference },
    memory: { learned: false, learnedCost: null, status, reason, cellBefore: knownCell ? knownCell.status : null, cellAfter: knownCell ? knownCell.status : null, retainedAfter: knownCell ? knownCell.retained : null, recordId },
    air1a: { action: d.action, strategy: d.strategy, reason: d.reason, memoHit, predicted: d.prediction ? { ...d.prediction.costs } : null },
  };
  return { process: 2, segment: "held-out", round, stage, job: job.id, instance: contract.id, arm: "adaptive", allocation: choice, held: allocation.held, ok: exec.ok, verified, outputSha256: exec.outputSha256, phases, costs: c, cost: c.total, wall: wallOfPhasesAR5(phases), attempts: exec.attempts, liveWorkersAfter: liveWorkersAR5(), contractSha256, trace };
}

/** Append-only journal: one line per round {round, records, prev, hash}; hash = sha256(prev + stable(records)). */
export type JournalLineAIR1A = { readonly round: number; readonly records: readonly RunRecordAIR1[]; readonly prev: string; readonly hash: string };
export const journalHashAIR1A = (prev: string, records: readonly RunRecordAIR1[]) => sha256Text(`${prev}\n${stableJson(records)}`);
export function startJournalAIR1A(path: string): void { writeFileSync(path, ""); }
export function appendJournalAIR1A(path: string, prev: string, round: number, records: readonly RunRecordAIR1[]): { hash: string; bytes: number } {
  const hash = journalHashAIR1A(prev, records);
  const line = `${JSON.stringify({ round, records, prev, hash })}\n`;
  appendFileSync(path, line);
  return { hash, bytes: Buffer.byteLength(line) };
}
export function verifyJournalAIR1A(text: string): { ok: boolean; lines: number; head: string; records: number; error: string | null } {
  let prev = "genesis"; let records = 0; let lines = 0;
  for (const raw of text.split("\n").filter(Boolean)) {
    const l = JSON.parse(raw) as JournalLineAIR1A;
    if (l.prev !== prev || journalHashAIR1A(prev, l.records) !== l.hash) return { ok: false, lines, head: prev, records, error: `chain broken at line ${lines + 1}` };
    prev = l.hash; lines += 1; records += l.records.length;
  }
  return { ok: true, lines, head: prev, records, error: null };
}

/** Held-out segment runner: AIR-1's round structure (prep, shuffled pairs, noise accounting), journal persist charged per round. */
export async function runHeldSegmentAIR1A(o: { suite: SuiteAIR1; ctx: HeldContextAIR1A; persist: (round: number, newRecords: readonly RunRecordAIR1[]) => { bytes: number; fileSha256: string; records: number }; log: (line: string) => void; references: Record<string, string> }): Promise<{ trials: TrialAIR1A[]; rounds: RoundAIR1[] }> {
  const segment: SegmentAIR1 = "held-out";
  const trials: TrialAIR1A[] = [];
  const roundsOut: RoundAIR1[] = [];
  for (let r = 0; r <= o.suite.heldRounds; r += 1) {
    const stage = r === 0 ? "warmup" : "measured";
    const tp = now();
    const prepared = prepareJobsAR5(jobsAIR1(o.suite, segment, r));
    for (const p of prepared) o.references[instanceKeyAIR1(segment, r, p.job.id)] = p.referenceSha256;
    const preparationSeconds = ns(tp, now()) / 1e9;
    const order = orderAIR1(o.suite, segment, r, prepared.length);
    const before = o.ctx.records.length;
    const busy0 = machineBusySecondsAR5();
    const cpu0 = processCpuSecondsAR5();
    const w0 = now();
    for (const { j, arm } of order) {
      const p = prepared[j]!;
      const t = arm === "adaptive" ? await heldCycleAIR1A(o.ctx, r, stage, p) : ((await fixedTrialAIR1(2, segment, r, stage, p, arm)) as TrialAIR1A);
      if (t.liveWorkersAfter !== 0) throw new Error(`live workers after trial ${t.instance} ${arm}`);
      trials.push(t);
      await tick();
    }
    const wallSeconds = ns(w0, now()) / 1e9;
    const machineBusySeconds = machineBusySecondsAR5() - busy0;
    const processCpuSeconds = processCpuSecondsAR5() - cpu0;
    const pt0 = now();
    const pr = o.persist(r, o.ctx.records.slice(before));
    const pns = ns(pt0, now());
    const round: RoundAIR1 = { process: 2, segment, round: r, stage, preparationSeconds, wallSeconds, machineBusySeconds, processCpuSeconds, foreignCores: Math.max(0, machineBusySeconds - processCpuSeconds) / wallSeconds, persist: { ns: pns, cost: (pns * P1) / 1e9, bytes: pr.bytes, fileSha256: pr.fileSha256, records: pr.records } };
    roundsOut.push(round);
    o.log(`P2 held-out round ${r} (${stage}) prep ${preparationSeconds.toFixed(1)} s, trials ${wallSeconds.toFixed(1)} s, foreign ${round.foreignCores.toFixed(2)} cores, persist ${(pns / 1e6).toFixed(2)} ms ${(pr.bytes / 1024).toFixed(0)} KiB`);
  }
  return { trials, rounds: roundsOut };
}

/** Exploration round numbers start here (contract round field), so no exploration instance collides with a development round. */
export const EXPLORATION_ROUND_OFFSET_AIR1A = 1000;
export type ExplorationStepAIR1A = {
  readonly step: number; readonly cell: string; readonly job: string; readonly instance: string; readonly seeds: readonly [number, number]; readonly candidate: string; readonly why: string;
  readonly ok: boolean; readonly verified: boolean; readonly outputSha256: string | null; readonly reference: string; readonly contractSha256: string; readonly fingerprint: string;
  readonly costs: { readonly execution: number; readonly planning: number; readonly verification: number; readonly memory: number; readonly total: number }; readonly learnedCost: number;
  readonly cellBefore: string; readonly cellAfter: string; readonly retainedAfter: string | null; readonly wall: number; readonly liveWorkersAfter: number; readonly recordId: string;
};

/** EXPLORATION_RULE_AIR1A: targeted development exploration of conditional cells within the declared budget. */
export async function exploreAIR1A(o: { ctx: CycleContextAIR1; devSpecs: readonly JobSpecAR5[]; budget: number; cellCap: number; seeds: readonly number[]; log: (line: string) => void; references: Record<string, string> }): Promise<{ steps: ExplorationStepAIR1A[]; conditionalBefore: string[]; conditionalAfter: string[]; stopped: string }> {
  const g = o.ctx.graph!;
  const firstSpec = new Map<string, JobSpecAR5>();
  for (const s of o.devSpecs) { const k = conditionKeyAIR1(computeAdapterAIR1.conditionsOf(s.params)); if (!firstSpec.has(k)) firstSpec.set(k, s); }
  const used = new Map<string, number>();
  const conditionalBefore = [...g.cells.values()].filter((c) => c.status === "conditional").map((c) => c.key).sort();
  const steps: ExplorationStepAIR1A[] = [];
  let stopped = "budget spent";
  for (let step = 0; step < o.budget; step += 1) {
    const t0 = now();
    const open = [...g.cells.values()].filter((c) => c.status === "conditional" && (used.get(c.key) ?? 0) < o.cellCap && firstSpec.has(c.key)).sort((a, b) => (used.get(a.key) ?? 0) - (used.get(b.key) ?? 0) || a.key.localeCompare(b.key));
    if (open.length === 0) { stopped = "no conditional cell with remaining budget"; break; }
    const cell = open[0]!;
    const actives = cell.candidates.filter((c) => c.state === "active");
    const order = (id: string) => FIXED_STRATEGIES_AIR1.indexOf(id as never);
    const pick = [...actives].sort((a, b) => a.costs.length - b.costs.length || (boundsAIR1(a.costs).mean ?? Infinity) - (boundsAIR1(b.costs).mean ?? Infinity) || order(a.id) - order(b.id))[0]!;
    const spec = firstSpec.get(cell.key)!;
    const seeds = [o.seeds[2 * step]!, o.seeds[2 * step + 1]!] as const;
    const round = EXPLORATION_ROUND_OFFSET_AIR1A + step;
    const t1 = now();
    const [prepared] = prepareJobsAR5([{ ...spec, index: 0, seeds }]);
    const tp = now();
    const job = prepared!.job;
    const contract = contractForAIR1(job, prepared!, "development", round, { preregistrationHash: o.ctx.preregistrationHash, adapterCodeSha256: o.ctx.running.adapterCodeSha256, knowledgeSha256: null, baseline: { strategy: null, cost: null, source: "exploration: no baseline" } }, true);
    const validation = validateContractAIR1(contract, computeAdapterAIR1.allowedPermissions);
    if (!validation.ok) throw new Error(`exploration contract ${contract.id} rejected: ${validation.errors.join("; ")}`);
    const contractSha256 = contractSha256AIR1(contract);
    const instance = instanceKeyAIR1("exploration", step, job.id);
    o.references[instance] = prepared!.referenceSha256;
    const t2 = now();
    const allocation = ALLOCATIONS_AR5.find((a) => a.id === pick.id)!;
    const exec = await executeAR5(job.params, job.seeds, prepared!.inputs, allocation, contract.constraints.timeBoundNs, contract.oracle.reference);
    const verified = exec.ok && exec.verified && exec.outputSha256 === contract.oracle.reference;
    const t3 = now();
    const phasesNoMem: PhasesAR5 = { decision: ns(t0, t1) + ns(tp, t2), memoryRead: 0, ...exec.phases, memoryWrite: 0 };
    const c0 = costsOfAIR1(phasesNoMem, allocation.held);
    const learnedCost = c0.execution + c0.verification;
    const before = cell.status;
    g.observe(cell, pick.id, learnedCost, verified, () => true);
    const recordId = sha256Text(`${contract.id}|explore|${step}`).slice(0, 16);
    o.ctx.records.push(sealRecordAIR1({
      id: recordId,
      workload: { id: job.id, instance: contract.id, family: job.params.kind, fingerprint: contract.input.fingerprint, contractSha256, conditions: computeAdapterAIR1.conditionsOf(job.params), segment: "development", round },
      strategy: { id: pick.id, mode: "explore", why: `exploration step ${step}: cell ${cell.key} (conditional), candidate with the fewest observations`, transfer: "exploration (development only)" },
      predicted: { cost: boundsAIR1(pick.costs).mean, source: "verified development mean of this candidate in this cell before the step" },
      actual: { cost: c0.total, wallSeconds: wallOfPhasesAR5(phasesNoMem), outputSha256: exec.outputSha256 },
      verification: { checked: true, verified, oracle: contract.oracle.reference },
      cost: { execution: c0.execution, planning: c0.planning, verification: c0.verification, memory: 0, learning: 0 },
      provenance: { process: 1, pid: o.ctx.pid, preregistrationHash: o.ctx.preregistrationHash, adapterCodeSha256: o.ctx.running.adapterCodeSha256, referenceSha256: prepared!.referenceSha256 },
      status: verified ? "uncertain" : "rejected", statusReason: verified ? "exploration observation recorded in the ExperienceGraph" : "exploration: verification failed; candidate rejected", reuseConditions: null,
    }));
    const memNs = ns(t3, now());
    const memory = (memNs * P1) / 1e9;
    used.set(cell.key, (used.get(cell.key) ?? 0) + 1);
    steps.push({ step, cell: cell.key, job: job.id, instance, seeds, candidate: pick.id, why: `fewest observations among ${actives.map((a) => `${a.id}:${a.costs.length}`).join(",")}`, ok: exec.ok, verified, outputSha256: exec.outputSha256, reference: contract.oracle.reference, contractSha256, fingerprint: contract.input.fingerprint, costs: { execution: c0.execution, planning: c0.planning, verification: c0.verification, memory, total: c0.total + memory }, learnedCost, cellBefore: before, cellAfter: cell.status, retainedAfter: cell.retained, wall: wallOfPhasesAR5(phasesNoMem), liveWorkersAfter: liveWorkersAR5(), recordId });
    if (liveWorkersAR5() !== 0) throw new Error("live workers after an exploration step");
    o.log(`explore ${step}: ${cell.key} ${pick.id} cost ${learnedCost.toFixed(5)} verified ${verified} -> ${cell.status}${cell.retained ? ` (${cell.retained})` : ""}`);
    await tick();
  }
  const conditionalAfter = [...g.cells.values()].filter((c) => c.status === "conditional").map((c) => c.key).sort();
  return { steps, conditionalBefore, conditionalAfter, stopped };
}
