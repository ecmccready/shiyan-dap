/**
 * Aethel Node v1.0 — the four customer-agent roles of the integrated build, wired between Workspace A and Workbench B.
 * These are proposed roles implemented as software modules over one decision engine; they are not separate autonomous
 * products, and none of them can commit to a customer, approve spend or deploy to production (see governance.ts).
 *   Agent A — Intelligence: validates the declared objective, plans it, selects capabilities, coordinates B/C/D, reports.
 *   Agent B — Execution: dispatches the approved workload through the compute abstraction, measures, verifies, reports.
 *   Agent C — Optimization: consults verified memory, predicts cost, selects a reusable strategy under the correctness gate.
 *   Agent D — Hardware: characterizes the workload and prepares Virtual Silicon or hardware experiment descriptors, never
 *             pretending an unavailable target ran.
 */
import { AethelDecisionEngine, PlanError } from "./decision-engine";
import { SUBSTRATES, simulateSystolic, type SimulationReport, type SubstrateId, type SubstrateStatus, type DispatchRefusal } from "./compute-abstraction";
import { authorize, proposalHash, type GateDecision, type Proposal } from "./governance";
import { issueObjectiveContract, issueResultContract, acceptAtWorkbenchB, acceptAtWorkspaceA, serializeContract, type ResultContract } from "./handoff";
import { validateObjective } from "./objective";
import { sha256Hex, sha256Typed } from "./sha256";
import { FAMILIES, type WorkloadInput } from "./workloads";
import type { Characterization, CustomerObjective, ExecutionPlan, LeafExecution, TraceHop } from "./types";

export type HardwareExperiment = {
  readonly substrate: SubstrateId;
  readonly status: SubstrateStatus;
  readonly executed: boolean;
  readonly evidenceClass: "SOFTWARE_SIMULATION_RESEARCH" | "NONE";
  readonly leafId: string | null;
  readonly simulation: SimulationReport | null;
  readonly simulationBitExactVsCpu: boolean | null;
  readonly simulationHash: string | null;
  readonly boundary: string;
};

export type ErrorLog = { readonly objectiveId: string; readonly agent: "A" | "B" | "C" | "D"; readonly kind: "invalid-objective" | "executor-crash" | "target-unavailable" | "plan-error"; readonly message: string; readonly handledBy: string };

export type ObjectiveRun = {
  readonly objectiveId: string;
  readonly accepted: boolean;
  readonly error: string | null;
  readonly contractHash: string | null;
  readonly contractRoundTrip: boolean;
  readonly resultContractHash: string | null;
  /** The Workbench B result contract returned to Workspace A (null when the objective was refused). */
  readonly resultContract: ResultContract | null;
  readonly resultAcceptedAtWorkspaceA: boolean;
  readonly plan: ExecutionPlan | null;
  readonly characterizations: readonly Characterization[];
  readonly experiments: readonly HardwareExperiment[];
  readonly executions: readonly LeafExecution[];
  readonly refusals: readonly DispatchRefusal[];
  readonly trace: readonly TraceHop[];
  readonly errors: readonly ErrorLog[];
  readonly proposals: readonly { readonly proposal: Proposal; readonly proposalHash: string; readonly gate: GateDecision; readonly agentForgedAttempt: GateDecision }[];
  readonly composedHash: string | null;
};

class Tracer {
  readonly hops: TraceHop[] = [];
  constructor(private readonly objectiveId: string) {}
  hop(agent: TraceHop["agent"], action: string): void {
    const hop = this.hops.length;
    const parent = hop === 0 ? null : this.hops[hop - 1].traceId;
    this.hops.push({ hop, agent, action, traceId: sha256Hex(`${this.objectiveId}|${hop}|${agent}|${action}|${parent ?? "root"}`).slice(0, 16), parentTraceId: parent });
  }
}

export class AgentA {
  constructor(private readonly engine: AethelDecisionEngine) {}
  intake(raw: unknown) { return validateObjective(raw); }
  plan(objective: CustomerObjective): ExecutionPlan { return this.engine.plan(objective); }
}

export class AgentD {
  constructor(private readonly engine: AethelDecisionEngine) {}
  characterize(plan: ExecutionPlan): Characterization[] { return plan.leaves.map((l) => this.engine.characterize(l)); }
  /** Prepare (and for Virtual Silicon, run) hardware experiments. Unavailable targets are described, never executed. */
  prepareExperiments(objective: CustomerObjective, plan: ExecutionPlan, inputs: ReadonlyMap<string, WorkloadInput>): HardwareExperiment[] {
    const out: HardwareExperiment[] = [];
    const want = new Set<SubstrateId>();
    if (objective.constraints.hardwareCharacterization) want.add("virtual-silicon");
    if (objective.constraints.preferredTarget !== "cpu") want.add(objective.constraints.preferredTarget);
    for (const id of want) {
      const d = SUBSTRATES[id];
      if (id === "virtual-silicon") {
        const leaf = plan.leaves.find((l) => FAMILIES[l.spec.family].kernelClass === "dense-linear-algebra");
        const input = leaf ? inputs.get(leaf.leafId) : undefined;
        if (!leaf || !input || (input.kind !== "matrix-pair" && input.kind !== "matrix")) { out.push({ substrate: id, status: d.status, executed: false, evidenceClass: "NONE", leafId: null, simulation: null, simulationBitExactVsCpu: null, simulationHash: null, boundary: `${d.boundary} No dense kernel in this objective; nothing simulated.` }); continue; }
        const t = Math.min(16, input.n), n = input.n;
        const tile = (m: Int32Array) => { const o = new Int32Array(t * t); for (let i = 0; i < t; i += 1) for (let j = 0; j < t; j += 1) o[i * t + j] = m[i * n + j]; return o; };
        const x = input.kind === "matrix-pair" ? tile(input.a) : (() => { const a = tile(input.a); const tr = new Int32Array(t * t); for (let i = 0; i < t; i += 1) for (let j = 0; j < t; j += 1) tr[j * t + i] = a[i * t + j]; return tr; })();
        const y = input.kind === "matrix-pair" ? tile(input.b) : tile(input.a);
        const sim = simulateSystolic(t, x, y);
        const ref = FAMILIES["int-matmul"].arms[0].run({ kind: "matrix-pair", n: t, a: x, b: y });
        out.push({ substrate: id, status: d.status, executed: true, evidenceClass: "SOFTWARE_SIMULATION_RESEARCH", leafId: leaf.leafId, simulation: sim.report, simulationBitExactVsCpu: sha256Typed(sim.output) === sha256Typed(ref), simulationHash: sha256Typed(sim.output), boundary: d.boundary });
      } else {
        out.push({ substrate: id, status: d.status, executed: false, evidenceClass: "NONE", leafId: null, simulation: null, simulationBitExactVsCpu: null, simulationHash: null, boundary: `Experiment descriptor prepared only. ${d.boundary}` });
      }
    }
    return out;
  }
}

export class AgentC {
  constructor(private readonly engine: AethelDecisionEngine) {}
  select(plan: ExecutionPlan, chars: readonly Characterization[]) { return plan.leaves.map((l, i) => this.engine.decide(l, chars[i])); }
}

export class AgentB {
  constructor(private readonly engine: AethelDecisionEngine) {}
  executeAndVerify(objective: CustomerObjective, plan: ExecutionPlan, decisions: ReturnType<AgentC["select"]>, inputs: ReadonlyMap<string, WorkloadInput>, errors: ErrorLog[]): { executions: LeafExecution[]; refusals: DispatchRefusal[]; outputs: Int32Array[] } {
    const executions: LeafExecution[] = [], refusals: DispatchRefusal[] = [], outputs: Int32Array[] = [];
    plan.leaves.forEach((leaf, i) => {
      const input = inputs.get(leaf.leafId);
      if (!input) throw new Error(`missing input for ${leaf.leafId}`);
      let decision = decisions[i];
      let pending;
      try {
        pending = this.engine.execute(leaf, input, decision, objective.constraints.preferredTarget, objective.injection === "executor-crash" && i === 0);
      } catch (e) {
        const fam = FAMILIES[leaf.spec.family];
        errors.push({ objectiveId: objective.objectiveId, agent: "B", kind: "executor-crash", message: e instanceof Error ? e.message : String(e), handledBy: `deterministic fallback: re-dispatch ${fam.baselineArm} on cpu` });
        decision = { ...decision, mode: "explore", runArms: [fam.baselineArm], chosenArm: fam.baselineArm, reuse: false, frozenPredictionMs: null, refinedPredictionMs: null, refinementFired: false, conditionalBaselineMs: null };
        pending = this.engine.execute(leaf, input, decision, "cpu");
      }
      for (const r of pending.refusals) { refusals.push(r); errors.push({ objectiveId: objective.objectiveId, agent: "B", kind: "target-unavailable", message: `${r.substrate}: ${r.code}`, handledBy: "fallback to cpu" }); }
      const { execution, delivered } = this.engine.verify(pending, input);
      this.engine.recordExperience(execution, objective.objectiveId);
      executions.push(execution);
      outputs.push(delivered);
    });
    return { executions, refusals, outputs };
  }
}

/** Coordinator (Agent A): the full Workspace A → Workbench B → Workspace A hand-off for one objective. */
/**
 * `data` is the customer's data supplied with the objective (Workspace A hands it over with the contract); a leaf without
 * supplied data is generated from its seed inside the objective and charged.
 */
export function runObjective(engine: AethelDecisionEngine, raw: unknown, data?: ReadonlyMap<string, WorkloadInput>): ObjectiveRun {
  const A = new AgentA(engine), B = new AgentB(engine), C = new AgentC(engine), D = new AgentD(engine);
  const id = typeof raw === "object" && raw !== null && "objectiveId" in raw && typeof (raw as { objectiveId: unknown }).objectiveId === "string" ? (raw as { objectiveId: string }).objectiveId : "unidentified";
  const tracer = new Tracer(id);
  const errors: ErrorLog[] = [];
  const empty = (error: string, contractHash: string | null = null): ObjectiveRun => ({ objectiveId: id, accepted: false, error, contractHash, contractRoundTrip: false, resultContractHash: null, resultContract: null, resultAcceptedAtWorkspaceA: false, plan: null, characterizations: [], experiments: [], executions: [], refusals: [], trace: tracer.hops, errors, proposals: [], composedHash: null });
  const intake = engine.ledger.time("PLANNING_COORDINATION", "agent A intake", () => A.intake(raw));
  tracer.hop("A", "intake");
  if (!intake.ok) { errors.push({ objectiveId: id, agent: "A", kind: "invalid-objective", message: intake.error, handledBy: "rejected at intake; nothing dispatched; memory untouched" }); return empty(intake.error); }
  const objective = intake.objective;
  // Workspace A issues the contract; Workbench B accepts it only if it verifies.
  const handoff = engine.ledger.time("PLANNING_COORDINATION", "workspace A → workbench B contract", () => { const c = issueObjectiveContract(objective); const text = serializeContract(c); const back = acceptAtWorkbenchB(text); return { c, text, back }; });
  tracer.hop("A", "issue Workspace A contract");
  if (!handoff.back.ok) { errors.push({ objectiveId: id, agent: "A", kind: "invalid-objective", message: handoff.back.error, handledBy: "rejected at Workbench B" }); return empty(handoff.back.error, handoff.c.contractHash); }
  const roundTrip = serializeContract(handoff.back.value) === handoff.text;
  let plan: ExecutionPlan;
  try { plan = engine.ledger.time("PLANNING_COORDINATION", "agent A plan", () => A.plan(objective)); }
  catch (e) { const msg = e instanceof PlanError ? e.message : String(e); errors.push({ objectiveId: id, agent: "A", kind: "plan-error", message: msg, handledBy: "rejected; nothing dispatched" }); return empty(msg, handoff.c.contractHash); }
  tracer.hop("A", "plan");
  const inputs = engine.ledger.time("PLANNING_COORDINATION", "receive customer data", () => new Map(plan.leaves.map((l) => [l.leafId, data?.get(l.leafId) ?? FAMILIES[l.spec.family].generate(l.spec)] as const)));
  const characterizations = engine.ledger.time("PLANNING_COORDINATION", "agent D characterize", () => D.characterize(plan));
  tracer.hop("D", "characterize");
  const experiments = engine.ledger.time("PLANNING_COORDINATION", "agent D experiments", () => D.prepareExperiments(objective, plan, inputs));
  tracer.hop("D", "prepare hardware experiments");
  const decisions = engine.ledger.time("PLANNING_COORDINATION", "agent C select", () => C.select(plan, characterizations));
  tracer.hop("C", "select strategies");
  const { executions, refusals, outputs } = B.executeAndVerify(objective, plan, decisions, inputs, errors);
  tracer.hop("B", "execute and verify");
  const composedHash = engine.ledger.time("PLANNING_COORDINATION", "compose", () => sha256Hex(executions.map((e) => e.deliveredHash).join("|")));
  void outputs;
  // Conversion proposals: agents propose, the gate blocks without a human sign-off.
  const proposals = engine.ledger.time("PLANNING_COORDINATION", "agent A proposals", () => (["customer-commitment", "spend-approval", "production-deployment"] as const).map((action, k) => {
    const proposal: Proposal = { proposalId: `${id}-p${k}`, action, objectiveId: id, proposedBy: "agent:A", summary: `${action} for ${id} (evidence bundle only; requires a human decision)`, humanApprovalRequired: true };
    const h = proposalHash(proposal);
    const gate = authorize(proposal, null);
    const agentForgedAttempt = authorize(proposal, { approverKind: "human", approverId: "agent:A", action, proposalHash: h, approvedAtIso: "2026-12-11T00:00:00Z" });
    return { proposal, proposalHash: h, gate, agentForgedAttempt };
  }));
  const result = engine.ledger.time("PLANNING_COORDINATION", "workbench B → workspace A result", () => {
    const rc: ResultContract = issueResultContract(handoff.c.contractHash, {
      objectiveId: id, accepted: true, error: null, planHash: plan.planHash, deliveredHashes: executions.map((e) => e.deliveredHash), verified: executions.every((e) => e.verified), chargedBeforeReportMs: engine.ledger.totalFor(id),
      traceIds: tracer.hops.map((h) => h.traceId), proposals: proposals.map((p) => ({ proposalId: p.proposal.proposalId, action: p.proposal.action, status: "PENDING_HUMAN_APPROVAL" as const })),
    });
    return { rc, back: acceptAtWorkspaceA(serializeContract(rc), handoff.c.contractHash) };
  });
  tracer.hop("A", "report to Workspace A");
  return { objectiveId: id, accepted: true, error: null, contractHash: handoff.c.contractHash, contractRoundTrip: roundTrip, resultContractHash: result.rc.contractHash, resultContract: result.rc, resultAcceptedAtWorkspaceA: result.back.ok, plan, characterizations, experiments, executions, refusals, trace: tracer.hops, errors, proposals, composedHash };
}
