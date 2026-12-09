/**
 * AIR-1 runtime: the five agents and the process runner.
 *   Profiler    builds the workload contract (G1 gate), the SystemModel state and the baseline.
 *   Strategist  asks the TransferEvaluator (REUSE / RECOMPUTE / ABSTAIN), the CounterfactualEngine (estimates, ΔV)
 *               and the ExperimentPlanner (the next bounded experiment, or exploit, or the declared default).
 *   Executor    runs the chosen strategy through the adapter's real dispatch (AR-5 executeAR5, bounded).
 *   Verifier    checks the delivered bytes against the contract's oracle reference.
 *   MemoryAgent updates the ExperienceGraph (development only), decides promoted / rejected / uncertain and the exact
 *               reuse conditions, and writes the durable run record.
 * Every agent step is timed and charged (planning, memory). No step needs a manual action. No Level 4 writes.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sha256Text, stableJson } from "../hash";
import { ALLOCATIONS_AR5, costOfPhasesAR5, executeAR5, liveWorkersAR5, machineBusySecondsAR5, priceAR5, processCpuSecondsAR5, wallOfPhasesAR5, type AllocationIdAR5, type AttemptAR5, type PhasesAR5 } from "../agent-runtime/dispatch-ar5";
import { prepareJobsAR5 } from "../agent-runtime/demo-ar5";
import { splitmix32 } from "../agent-runtime/kernels-ar5";
import type { JobAR5 } from "../agent-runtime/suite-ar5";
import { CONTRACT_SCHEMA_AIR1, CONTRACT_VERSION_AIR1, conditionKeyAIR1, contractSha256AIR1, validateContractAIR1, type WorkloadContractAIR1 } from "./contract-air1";
import { COMPUTE_BOUND_NS_AIR1, COMPUTE_DECLARED_BASELINE_AIR1, COMPUTE_MEMORY_BUDGET_BYTES_AIR1, COMPUTE_PERMISSIONS_AIR1, computeAdapterAIR1, determinantsAIR1, memoryNeedAIR1 } from "./compute-adapter-air1";
import { RuntimeCounterfactualEngineAIR1, RuntimeExperienceGraphAIR1, RuntimeExperimentPlannerAIR1, RuntimeSystemModelAIR1, RuntimeTransferEvaluatorAIR1, type CellAIR1, type EstimateAIR1, type ReuseContextAIR1, type TransferDecisionAIR1 } from "./modules-air1";
import { sealRecordAIR1, type RunRecordAIR1 } from "./durable-air1";
import { ARMS_AIR1, jobsAIR1, type ArmAIR1, type SegmentAIR1, type SuiteAIR1 } from "./protocol-air1";

export type PreparedAIR1 = ReturnType<typeof prepareJobsAR5>[number];

/** Files whose content defines the adapter (the reuse context carries their sha256; a code change forces RECOMPUTE). */
export const ADAPTER_CODE_FILES_AIR1 = [
  "src/lib/capability/engine/improvement-runtime/compute-adapter-air1.ts",
  "src/lib/capability/engine/agent-runtime/kernels-ar5.ts",
  "src/lib/capability/engine/agent-runtime/dispatch-ar5.ts",
] as const;
export const adapterCodeSha256AIR1 = (root: string) => sha256Text(ADAPTER_CODE_FILES_AIR1.map((rel) => `${rel}\n${readFileSync(join(root, rel), "utf8")}`).join("\n"));

const now = () => process.hrtime.bigint();
const ns = (a: bigint, b: bigint) => Number(b - a);
const P1 = priceAR5(1);
const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

export type CostsAIR1 = { readonly execution: number; readonly planning: number; readonly verification: number; readonly memory: number };
export function costsOfAIR1(phases: PhasesAR5, held: number): CostsAIR1 & { readonly total: number } {
  const total = costOfPhasesAR5(phases, held);
  const planning = (phases.decision * P1) / 1e9;
  const verification = (phases.verify * P1) / 1e9;
  const memory = ((phases.memoryRead + phases.memoryWrite) * P1) / 1e9;
  return { execution: total - planning - verification - memory, planning, verification, memory, total };
}

export type TraceAIR1 = {
  readonly profiler: { readonly contractSha256: string; readonly valid: boolean; readonly errors: readonly string[]; readonly conditionKey: string; readonly features: Readonly<Record<string, number>>; readonly baseline: WorkloadContractAIR1["baseline"] };
  readonly strategist: { readonly transfer: TransferDecisionAIR1; readonly estimates: readonly EstimateAIR1[]; readonly mode: string; readonly choice: string; readonly why: string; readonly ranked: readonly { readonly id: string; readonly score: number; readonly rank: number }[] };
  readonly executor: { readonly allocation: AllocationIdAR5; readonly attempts: number; readonly ok: boolean };
  readonly verifier: { readonly checked: true; readonly verified: boolean; readonly outputSha256: string | null; readonly reference: string };
  readonly memory: { readonly learned: boolean; readonly learnedCost: number | null; readonly status: RunRecordAIR1["status"]; readonly reason: string; readonly cellBefore: string | null; readonly cellAfter: string | null; readonly retainedAfter: string | null; readonly recordId: string };
};

export type TrialAIR1 = {
  readonly process: 1 | 2;
  readonly segment: SegmentAIR1 | "probe";
  readonly round: number;
  readonly stage: "warmup" | "measured" | "probe";
  readonly job: string;
  readonly instance: string;
  readonly arm: ArmAIR1;
  readonly allocation: AllocationIdAR5;
  readonly held: number;
  readonly ok: boolean;
  readonly verified: boolean;
  readonly outputSha256: string | null;
  readonly phases: PhasesAR5;
  readonly costs: CostsAIR1;
  readonly cost: number;
  readonly wall: number;
  readonly attempts: readonly AttemptAR5[];
  readonly liveWorkersAfter: number;
  readonly contractSha256: string | null;
  readonly trace: TraceAIR1 | null;
};

export type CycleContextAIR1 = {
  readonly process: 1 | 2;
  readonly pid: number;
  readonly preregistrationHash: string;
  readonly running: ReuseContextAIR1;
  /** Knowledge as loaded (P2) or as being learned (P1). */
  graph: RuntimeExperienceGraphAIR1 | null;
  stored: ReuseContextAIR1 | null;
  defaultStrategy: AllocationIdAR5 | null;
  knowledgeSha256: string | null;
  readonly records: RunRecordAIR1[];
};

export const instanceKeyAIR1 = (segment: string, round: number, jobId: string) => `${segment}|${round}|${jobId}`;

export function contractForAIR1(job: JobAR5, prepared: PreparedAIR1, segment: SegmentAIR1 | "probe" | "smoke", round: number, ctx: { preregistrationHash: string; adapterCodeSha256: string; knowledgeSha256: string | null; baseline: { strategy: string | null; cost: number | null; source: string } }, learningAllowed: boolean): WorkloadContractAIR1<JobAR5["params"]> {
  const conditions = computeAdapterAIR1.conditionsOf(job.params);
  const fingerprint = computeAdapterAIR1.fingerprintOf(job.params, determinantsAIR1(job.params, job.seeds));
  const hashes: Record<string, string> = { reference: prepared.referenceSha256, fingerprint, preregistration: ctx.preregistrationHash, adapterCode: ctx.adapterCodeSha256 };
  if (ctx.knowledgeSha256) hashes.knowledge = ctx.knowledgeSha256;
  return {
    schema: CONTRACT_SCHEMA_AIR1, version: CONTRACT_VERSION_AIR1,
    id: instanceKeyAIR1(segment, round, job.id), domain: computeAdapterAIR1.id,
    objective: { metric: "cost-per-verified-outcome", direction: "minimize", statement: "Lower J = total measured cost / verified outcomes for this workload family; a result counts only if it matches the oracle bit-exactly." },
    input: { workload: job.id, family: job.params.kind, params: job.params, fingerprint },
    oracle: { kind: "sha256-bit-exact", method: "SHA-256 of the delivered output bytes equals the SHA-256 of the independent single-threaded reference implementation (kernels-ar5 referenceOutput)", reference: prepared.referenceSha256 },
    baseline: { strategy: ctx.baseline.strategy, result: prepared.referenceSha256, cost: ctx.baseline.cost, source: ctx.baseline.source },
    constraints: { timeBoundNs: COMPUTE_BOUND_NS_AIR1, memoryBytes: Math.max(memoryNeedAIR1(job.params), 1), computeCores: 9, permissions: COMPUTE_PERMISSIONS_AIR1 },
    candidates: computeAdapterAIR1.candidatesOf(job.params),
    evaluation: { segment: segment === "smoke" ? "smoke" : segment, round, conditions, learningAllowed },
    evidence: { measurements: ["phase timings (process.hrtime.bigint)", "price-proxy cost per phase", "output sha256", "verification result", "foreign CPU load per round"], hashes, provenance: `AIR-1 process, adapter ${computeAdapterAIR1.id} v${computeAdapterAIR1.version}, memory budget ${COMPUTE_MEMORY_BUDGET_BYTES_AIR1} bytes` },
  };
}

/** Fixed strategy trial (measurement arm). */
export async function fixedTrialAIR1(proc: 1 | 2, segment: SegmentAIR1 | "probe", round: number, stage: TrialAIR1["stage"], prepared: PreparedAIR1, arm: Exclude<ArmAIR1, "adaptive">, referenceOverride: string | null = null): Promise<TrialAIR1> {
  const allocation = ALLOCATIONS_AR5.find((a) => a.id === arm)!;
  const ref = referenceOverride ?? prepared.referenceSha256;
  const exec = await executeAR5(prepared.job.params, prepared.job.seeds, prepared.inputs, allocation, COMPUTE_BOUND_NS_AIR1, ref);
  const phases: PhasesAR5 = { decision: 0, memoryRead: 0, ...exec.phases, memoryWrite: 0 };
  const c = costsOfAIR1(phases, allocation.held);
  return { process: proc, segment, round, stage, job: prepared.job.id, instance: instanceKeyAIR1(segment, round, prepared.job.id), arm, allocation: arm, held: allocation.held, ok: exec.ok, verified: exec.verified, outputSha256: exec.outputSha256, phases, costs: c, cost: c.total, wall: wallOfPhasesAR5(phases), attempts: exec.attempts, liveWorkersAfter: liveWorkersAR5(), contractSha256: null, trace: null };
}

/** One full adaptive cycle on one workload instance. */
export async function adaptiveCycleAIR1(ctx: CycleContextAIR1, segment: SegmentAIR1, round: number, stage: "warmup" | "measured", prepared: PreparedAIR1): Promise<TrialAIR1> {
  const learning = segment === "development";
  const job = prepared.job;
  // Profiler
  const t0 = now();
  const conditions = computeAdapterAIR1.conditionsOf(job.params);
  const key = conditionKeyAIR1(conditions);
  const knownCell = ctx.graph?.cells.get(key) ?? null;
  const baseStrategy = ctx.defaultStrategy ?? COMPUTE_DECLARED_BASELINE_AIR1;
  const baseCost = knownCell?.candidates.find((c) => c.id === baseStrategy)?.costs;
  const baseline = { strategy: baseStrategy, cost: baseCost && baseCost.length ? baseCost.reduce((s, x) => s + x, 0) / baseCost.length : null, source: ctx.defaultStrategy ? "declared default strategy (lowest development J); cost = its verified development mean in this cell, if any" : "repository default execution (inline); no development evidence yet" };
  const contract = contractForAIR1(job, prepared, segment, round, { preregistrationHash: ctx.preregistrationHash, adapterCodeSha256: ctx.running.adapterCodeSha256, knowledgeSha256: ctx.knowledgeSha256, baseline }, learning);
  const validation = validateContractAIR1(contract, computeAdapterAIR1.allowedPermissions);
  if (!validation.ok) throw new Error(`contract ${contract.id} rejected: ${validation.errors.join("; ")}`);
  const state = RuntimeSystemModelAIR1.state(contract, computeAdapterAIR1);
  const contractSha256 = contractSha256AIR1(contract);
  // Strategist
  const transfer = RuntimeTransferEvaluatorAIR1.decide(conditions, ctx.graph, ctx.stored, ctx.running);
  const candidateIds = contract.candidates.map((c) => c.id);
  let cell: CellAIR1;
  if (learning) {
    if (!ctx.graph) ctx.graph = new RuntimeExperienceGraphAIR1();
    cell = ctx.graph.cell(conditions, candidateIds);
  } else cell = knownCell ?? { key, conditions, candidates: [], status: "conditional", retained: null, promotion: null, observations: 0 };
  const estimates = RuntimeCounterfactualEngineAIR1.estimate(knownCell ?? (learning ? cell : null), candidateIds, baseStrategy);
  const plan = RuntimeExperimentPlannerAIR1.plan(cell, transfer, learning, ctx.defaultStrategy ?? COMPUTE_DECLARED_BASELINE_AIR1);
  const choice = plan.choice as AllocationIdAR5;
  const predicted = estimates.find((e) => e.id === choice)?.predictedCost ?? null;
  const t1 = now();
  // Executor + Verifier (the verification phase is timed inside executeAR5 against the contract's oracle reference)
  const allocation = ALLOCATIONS_AR5.find((a) => a.id === choice)!;
  const exec = await executeAR5(job.params, job.seeds, prepared.inputs, allocation, contract.constraints.timeBoundNs, contract.oracle.reference);
  const verified = exec.ok && exec.verified && exec.outputSha256 === contract.oracle.reference;
  // Memory Agent
  const t2 = now();
  const phasesNoMem: PhasesAR5 = { decision: ns(t0, t1), memoryRead: 0, ...exec.phases, memoryWrite: 0 };
  const trialCostNoMem = costsOfAIR1(phasesNoMem, allocation.held);
  let learned = false;
  let learnedCost: number | null = null;
  let cellBefore: string | null = learning || knownCell ? cell.status : null;
  let status: RunRecordAIR1["status"] = "uncertain";
  let reason: string;
  if (learning && stage === "measured") {
    learnedCost = trialCostNoMem.execution + trialCostNoMem.verification;
    const r = ctx.graph!.observe(cell, choice, learnedCost, verified, () => true);
    learned = true;
    cellBefore = r.before;
    const cand = cell.candidates.find((c) => c.id === choice)!;
    if (!verified) { status = "rejected"; reason = "verification failed: the candidate is rejected for this cell and can never be promoted"; }
    else if (cell.retained === choice) { status = "promoted"; reason = `cell ${cell.key} retains ${choice} (promotion C ∧ P ∧ R ∧ G holds)`; }
    else if (cand.state === "eliminated" || cand.state === "rejected") { status = "rejected"; reason = `${choice} is ${cand.state} in cell ${cell.key} (dominated by the bounds or failed)`; }
    else reason = `cell ${cell.key} is ${cell.status}: evidence not yet sufficient to promote ${choice}`;
  } else if (learning) reason = "development warmup round: verified but not learned (excluded by the protocol)";
  else reason = verified ? "held-out evaluation only: verified, recorded, never admitted for reuse (learning disabled on held-out)" : "held-out evaluation: verification failed";
  if (!verified && status !== "rejected") status = "rejected";
  const reuseConditions = status === "promoted" ? { conditionKey: cell.key, context: ctx.running, requires: "exact condition key and reuse context match; the cell stays RETAINED (n >= N_MIN, separated bounds, no failed verification)" } : null;
  const recordId = sha256Text(`${contract.id}|${ctx.process}`).slice(0, 16);
  const memNsBeforeRecord = ns(t2, now());
  const record = sealRecordAIR1({
    id: recordId,
    workload: { id: job.id, instance: contract.id, family: job.params.kind, fingerprint: contract.input.fingerprint, contractSha256, conditions, segment, round },
    strategy: { id: choice, mode: plan.mode, why: plan.why, transfer: `${transfer.action}${transfer.verdict ? ` (${transfer.verdict})` : ""}: ${transfer.reason}` },
    predicted: { cost: predicted, source: predicted === null ? "no verified estimate for this strategy in this cell" : "verified development mean of this strategy in this cell (C_execution + C_verification)" },
    actual: { cost: trialCostNoMem.total, wallSeconds: wallOfPhasesAR5(phasesNoMem), outputSha256: exec.outputSha256 },
    verification: { checked: true, verified, oracle: contract.oracle.reference },
    cost: { execution: trialCostNoMem.execution, planning: trialCostNoMem.planning, verification: trialCostNoMem.verification, memory: (memNsBeforeRecord * P1) / 1e9, learning: learning && stage === "measured" ? trialCostNoMem.total : 0 },
    provenance: { process: ctx.process, pid: ctx.pid, preregistrationHash: ctx.preregistrationHash, adapterCodeSha256: ctx.running.adapterCodeSha256, referenceSha256: prepared.referenceSha256 },
    status, statusReason: reason, reuseConditions,
  });
  ctx.records.push(record);
  const t3 = now();
  const phases: PhasesAR5 = { ...phasesNoMem, memoryWrite: ns(t2, t3) };
  const c = costsOfAIR1(phases, allocation.held);
  void state;
  const trace: TraceAIR1 = {
    profiler: { contractSha256, valid: true, errors: [], conditionKey: key, features: state.x_t.features, baseline: contract.baseline },
    strategist: { transfer, estimates, mode: plan.mode, choice, why: plan.why, ranked: plan.ranked.map((r) => ({ id: r.id, score: r.score, rank: r.rank })) },
    executor: { allocation: choice, attempts: exec.attempts.length, ok: exec.ok },
    verifier: { checked: true, verified, outputSha256: exec.outputSha256, reference: contract.oracle.reference },
    memory: { learned, learnedCost, status, reason, cellBefore, cellAfter: learning || knownCell ? cell.status : null, retainedAfter: learning || knownCell ? cell.retained : null, recordId },
  };
  return { process: ctx.process, segment, round, stage, job: job.id, instance: contract.id, arm: "adaptive", allocation: choice, held: allocation.held, ok: exec.ok, verified, outputSha256: exec.outputSha256, phases, costs: c, cost: c.total, wall: wallOfPhasesAR5(phases), attempts: exec.attempts, liveWorkersAfter: liveWorkersAR5(), contractSha256, trace };
}

export function shuffleAIR1<T>(items: readonly T[], seed: number): T[] {
  const next = splitmix32(seed);
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) { const j = next() % (i + 1); const t = out[i]!; out[i] = out[j]!; out[j] = t; }
  return out;
}
export const globalRoundAIR1 = (segment: SegmentAIR1, round: number) => (segment === "development" ? round : 1000 + round);
export const orderAIR1 = (suite: SuiteAIR1, segment: SegmentAIR1, round: number, jobs: number) =>
  shuffleAIR1(Array.from({ length: jobs }, (_, j) => ARMS_AIR1.map((arm) => ({ j, arm }))).flat(), suite.orderSeed + globalRoundAIR1(segment, round));

export type RoundAIR1 = { readonly process: 1 | 2; readonly segment: SegmentAIR1; readonly round: number; readonly stage: "warmup" | "measured"; readonly preparationSeconds: number; readonly wallSeconds: number; readonly machineBusySeconds: number; readonly processCpuSeconds: number; readonly foreignCores: number; readonly persist: { readonly ns: number; readonly cost: number; readonly bytes: number; readonly fileSha256: string; readonly records: number } | null };

/** Run one segment (all rounds) in this process. `persist` is called after every round and its time is charged to the adaptive arm (C_memory). */
export async function runSegmentAIR1(o: { proc: 1 | 2; suite: SuiteAIR1; segment: SegmentAIR1; ctx: CycleContextAIR1; persist: (round: number) => { bytes: number; fileSha256: string; records: number }; log: (line: string) => void; references: Record<string, string> }): Promise<{ trials: TrialAIR1[]; rounds: RoundAIR1[] }> {
  const rounds = o.segment === "development" ? o.suite.devRounds : o.suite.heldRounds;
  const trials: TrialAIR1[] = [];
  const roundsOut: RoundAIR1[] = [];
  for (let r = 0; r <= rounds; r += 1) {
    const stage = r === 0 ? "warmup" : "measured";
    const tp = now();
    const jobs = jobsAIR1(o.suite, o.segment, r);
    const prepared = prepareJobsAR5(jobs);
    for (const p of prepared) o.references[instanceKeyAIR1(o.segment, r, p.job.id)] = p.referenceSha256;
    const preparationSeconds = ns(tp, now()) / 1e9;
    const order = orderAIR1(o.suite, o.segment, r, prepared.length);
    const busy0 = machineBusySecondsAR5();
    const cpu0 = processCpuSecondsAR5();
    const w0 = now();
    for (const { j, arm } of order) {
      const p = prepared[j]!;
      const t = arm === "adaptive" ? await adaptiveCycleAIR1(o.ctx, o.segment, r, stage, p) : await fixedTrialAIR1(o.proc, o.segment, r, stage, p, arm);
      if (t.liveWorkersAfter !== 0) throw new Error(`live workers after trial ${t.instance} ${arm}`);
      trials.push(t);
      await tick();
    }
    const wallSeconds = ns(w0, now()) / 1e9;
    const machineBusySeconds = machineBusySecondsAR5() - busy0;
    const processCpuSeconds = processCpuSecondsAR5() - cpu0;
    const pt0 = now();
    const pr = o.persist(r);
    const pns = ns(pt0, now());
    const round: RoundAIR1 = { process: o.proc, segment: o.segment, round: r, stage, preparationSeconds, wallSeconds, machineBusySeconds, processCpuSeconds, foreignCores: Math.max(0, machineBusySeconds - processCpuSeconds) / wallSeconds, persist: { ns: pns, cost: (pns * P1) / 1e9, bytes: pr.bytes, fileSha256: pr.fileSha256, records: pr.records } };
    roundsOut.push(round);
    o.log(`P${o.proc} ${o.segment} round ${r} (${stage}) prep ${preparationSeconds.toFixed(1)} s, trials ${wallSeconds.toFixed(1)} s, foreign ${round.foreignCores.toFixed(2)} cores, persist ${(pns / 1e6).toFixed(1)} ms ${(pr.bytes / 1024).toFixed(0)} KiB`);
  }
  return { trials, rounds: roundsOut };
}

export const stableTextAIR1 = (v: unknown) => stableJson(v);
