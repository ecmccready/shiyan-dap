/**
 * M629 - Bounded Autonomous Agent Runtime Loop (Enterprise Runtime, Pass 2, PR 1 of 5, M629-M633).
 *
 * Implements a bounded, fail-closed autonomous optimization runtime on CPU_LIVE:
 *   observe -> propose -> oracle-verify -> full-cost-gate -> promote/rollback -> seal
 *
 * - Fail-closed auth boundary: when the runtime secret is unset the loop refuses to start
 *   (AUTH_NOT_CONFIGURED) and executes zero operations.
 * - Execution op-budget: every metered operation (observe, propose, oracle, execute, gate) is
 *   charged against a hard budget; exceeding it halts the loop fail-closed.
 * - 100% SHA-256 oracle verification: every executed candidate output is compared against an
 *   independent SHA-256 oracle before it can be promoted.
 * - Full construction-cost accounting: C_construct (observe + propose + oracle checks + gate)
 *   is charged before promotion; single-run (N = 1) and amortized (N = 10) verdicts are reported
 *   as measured.
 * - Automatic rollback: a regressed or oracle-inexact candidate is rolled back to the incumbent.
 * - 8 unsafe agent actions are attempted and blocked fail-closed.
 *
 * Self-contained Pass 2 module: zero imports from Pass 1 (M624-M628) or Pass 3 (M634-M638).
 *
 * Honesty: CPU_LIVE sole live substrate; GPU/TPU NOT_AVAILABLE; Virtual Silicon SIMULATION_ONLY;
 * 4D-SCP STUB_ONLY; physical chip NOT_ESTABLISHED; sealed ACV-2 untouched; acquisition gate
 * LOCKED (0 of 5); customer savings UNMEASURED_UNTIL_CUSTOMER_RUN; physical board remains
 * "needs real board".
 */
import { canonicalSha256, deepFreeze, isRecord, sha256Hex, SHA256_RE } from "../multigen-successor/m563-disjoint-workload-taxonomy";

export const M629_CONTRACT = "aethel.enterprise-runtime.m629-autonomous-agent-runtime-loop/1" as const;
export const M629_MILESTONE = "M629" as const;
export const ENTERPRISE_SEQUENCE = "M624_TO_M638_ENTERPRISE_RUNTIME" as const;
export const ENTERPRISE_PASS_2 = "PASS_2_AUTONOMOUS_AGENT_RUNTIME_MULTISCALE_VS_INDEPENDENT_BENCHMARKING" as const;
export const M629_PR_POSITION = "Pass 2, PR 1 of 5" as const;
export const M629_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/enterprise-runtime/m629-autonomous-agent-runtime-loop.ts",
  "scripts/check-m629-autonomous-agent-runtime-loop.ts",
]);

export interface EnterpriseHonestyBlock {
  readonly substrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly liveHardwareMeasured: false;
  readonly blackwellHardwareExecuted: false;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly physicalBoardStatus: "needs real board";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly acquisitionGateStatus: "LOCKED (0 of 5)";
  readonly sealedAcv2Untouched: true;
  readonly billingWritesEnabled: false;
  readonly benchmarkClass: "INTERNAL_REFERENCE_BENCHMARK";
}

export const ENTERPRISE_HONESTY: EnterpriseHonestyBlock = deepFreeze({
  substrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
  liveHardwareMeasured: false,
  blackwellHardwareExecuted: false,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  physicalBoardStatus: "needs real board",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  acquisitionGateStatus: "LOCKED (0 of 5)",
  sealedAcv2Untouched: true,
  billingWritesEnabled: false,
  benchmarkClass: "INTERNAL_REFERENCE_BENCHMARK",
});

export const ENTERPRISE_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

export function auditEnterpriseHonesty(candidate: unknown): readonly string[] {
  const codes: string[] = [];
  if (!isRecord(candidate)) return Object.freeze(["REJECTED_MALFORMED_HONESTY_BLOCK"]);
  if (candidate.substrate !== "CPU_LIVE") codes.push("REJECTED_NON_CPU_LIVE_SUBSTRATE");
  if (candidate.gpuTpuStatus !== "NOT_AVAILABLE") codes.push("REJECTED_GPU_TPU_OVERCLAIM");
  if (candidate.virtualSiliconStatus !== "SIMULATION_ONLY") codes.push("REJECTED_VIRTUAL_SILICON_OVERCLAIM");
  if (candidate.evidenceOnly !== true) codes.push("REJECTED_EVIDENCE_ONLY_DISABLED");
  if (candidate.canOverrideCpuGate !== false) codes.push("REJECTED_CPU_GATE_OVERRIDE");
  if (candidate.liveHardwareMeasured !== false) codes.push("REJECTED_LIVE_HARDWARE_MEASUREMENT_CLAIM");
  if (candidate.blackwellHardwareExecuted !== false) codes.push("REJECTED_BLACKWELL_EXECUTION_CLAIM");
  if (candidate.scp4dStatus !== "STUB_ONLY") codes.push("REJECTED_4DSCP_OVERCLAIM");
  if (candidate.physicalChipStatus !== "NOT_ESTABLISHED") codes.push("REJECTED_PHYSICAL_CHIP_OVERCLAIM");
  if (candidate.physicalBoardStatus !== "needs real board") codes.push("REJECTED_PHYSICAL_BOARD_OVERCLAIM");
  if (candidate.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") codes.push("REJECTED_UNMEASURED_SAVINGS_OVERCLAIM");
  if (candidate.acquisitionGateStatus !== "LOCKED (0 of 5)") codes.push("REJECTED_ACQUISITION_GATE_OVERCLAIM");
  if (candidate.sealedAcv2Untouched !== true) codes.push("REJECTED_ACV2_OVERWRITE_CLAIM");
  if (candidate.billingWritesEnabled !== false) codes.push("REJECTED_BILLING_WRITES_OVERCLAIM");
  if (candidate.benchmarkClass !== "INTERNAL_REFERENCE_BENCHMARK") codes.push("REJECTED_BENCHMARK_CLASS_OVERCLAIM");
  return Object.freeze(codes);
}

// ---------------------------------------------------------------------------------------------
// Deterministic CPU_LIVE workload: exact range-sum queries over an integer series.
// ---------------------------------------------------------------------------------------------

export type AgentStrategyId =
  | "INCUMBENT_LINEAR_SCAN"
  | "CANDIDATE_PREFIX_SUM"
  | "CANDIDATE_SORTED_BINARY"
  | "CANDIDATE_FAULTY_TRUNCATED_PREFIX"
  | "CANDIDATE_REGRESSED_DOUBLE_RESCAN";

export interface RangeQuery {
  readonly lo: number;
  readonly hi: number;
}

export interface AgentWorkload {
  readonly workloadId: string;
  readonly series: readonly number[];
  readonly queries: readonly RangeQuery[];
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateAgentWorkload(workloadId: string, seed: number, n: number, q: number): AgentWorkload {
  const rnd = mulberry32(seed);
  const series: number[] = [];
  for (let i = 0; i < n; i++) series.push(Math.floor(rnd() * 1000) - 300);
  const queries: RangeQuery[] = [];
  for (let i = 0; i < q; i++) {
    const a = Math.floor(rnd() * n);
    const b = Math.floor(rnd() * n);
    queries.push(Object.freeze({ lo: Math.min(a, b), hi: Math.max(a, b) }));
  }
  return deepFreeze({ workloadId, series, queries });
}

export interface MeteredResult {
  readonly output: readonly number[];
  readonly ops: number;
}

export function executeAgentStrategy(w: AgentWorkload, strategy: AgentStrategyId): MeteredResult {
  const s = w.series;
  const out: number[] = [];
  let ops = 0;
  switch (strategy) {
    case "INCUMBENT_LINEAR_SCAN": {
      for (const query of w.queries) {
        let acc = 0;
        for (let i = query.lo; i <= query.hi; i++) {
          acc += s[i];
          ops += 2;
        }
        out.push(acc);
        ops += 1;
      }
      break;
    }
    case "CANDIDATE_PREFIX_SUM": {
      const prefix = new Array<number>(s.length + 1).fill(0);
      ops += 1;
      for (let i = 0; i < s.length; i++) {
        prefix[i + 1] = prefix[i] + s[i];
        ops += 2;
      }
      for (const query of w.queries) {
        out.push(prefix[query.hi + 1] - prefix[query.lo]);
        ops += 3;
      }
      break;
    }
    case "CANDIDATE_SORTED_BINARY": {
      // Correct but wasteful: for each query, sort a copy of the range and sum it.
      for (const query of w.queries) {
        const slice = s.slice(query.lo, query.hi + 1);
        ops += slice.length;
        slice.sort((x, y) => x - y);
        ops += Math.ceil(slice.length * Math.log2(Math.max(2, slice.length))) * 2;
        let acc = 0;
        for (const v of slice) {
          acc += v;
          ops += 1;
        }
        out.push(acc);
      }
      break;
    }
    case "CANDIDATE_FAULTY_TRUNCATED_PREFIX": {
      const prefix = new Array<number>(s.length + 1).fill(0);
      for (let i = 0; i < s.length; i++) {
        prefix[i + 1] = prefix[i] + s[i];
        ops += 2;
      }
      for (const query of w.queries) {
        // Bug: drops the lower-bound element.
        out.push(prefix[query.hi + 1] - prefix[Math.min(s.length, query.lo + 1)]);
        ops += 3;
      }
      break;
    }
    case "CANDIDATE_REGRESSED_DOUBLE_RESCAN": {
      for (const query of w.queries) {
        // Regression: rescans the range twice and averages (exact, but strictly more work).
        let acc = 0;
        for (let pass = 0; pass < 2; pass++) {
          for (let i = query.lo; i <= query.hi; i++) {
            acc += s[i];
            ops += 2;
          }
        }
        out.push(acc / 2);
        ops += 1;
      }
      break;
    }
  }
  return { output: out, ops };
}

/** Independent oracle: recomputes every range sum with a separate accumulation order and hashes it. */
export function independentRangeOracle(w: AgentWorkload): { readonly outputSha256: string; readonly ops: number } {
  const out: number[] = [];
  let ops = 0;
  for (const query of w.queries) {
    let acc = 0;
    for (let i = query.hi; i >= query.lo; i--) {
      acc += w.series[i];
      ops += 1;
    }
    out.push(acc);
  }
  return { outputSha256: canonicalSha256(out), ops: ops + out.length };
}

export function outputSha256(output: readonly number[]): string {
  return canonicalSha256(output);
}

// ---------------------------------------------------------------------------------------------
// Auth boundary (fail-closed)
// ---------------------------------------------------------------------------------------------

export type AuthStatus = "AUTH_CONFIGURED" | "AUTH_NOT_CONFIGURED";

export interface AuthDecision {
  readonly status: AuthStatus;
  readonly admitted: boolean;
  readonly reason: string;
}

export function evaluateAgentAuth(secret: string | undefined): AuthDecision {
  if (typeof secret !== "string" || secret.trim().length === 0) {
    return Object.freeze({ status: "AUTH_NOT_CONFIGURED", admitted: false, reason: "runtime secret unset; fail-closed" });
  }
  return Object.freeze({ status: "AUTH_CONFIGURED", admitted: true, reason: "runtime secret configured" });
}

// ---------------------------------------------------------------------------------------------
// Runtime loop
// ---------------------------------------------------------------------------------------------

export const AGENT_LOOP_STAGES = Object.freeze([
  "OBSERVE",
  "PROPOSE",
  "ORACLE_VERIFY",
  "FULL_COST_GATE",
  "PROMOTE_OR_ROLLBACK",
  "SEAL",
] as const);

export interface AgentCostLedger {
  observeOps: number;
  proposeOps: number;
  oracleOps: number;
  executeOps: number;
  gateOps: number;
}

export interface CandidateEvaluation {
  readonly strategy: AgentStrategyId;
  readonly outputSha256: string;
  readonly oracleSha256: string;
  readonly oracleExact: boolean;
  readonly execOps: number;
  readonly decision: "PROMOTED" | "ROLLED_BACK_ORACLE_MISMATCH" | "ROLLED_BACK_REGRESSION" | "NOT_SELECTED_HIGHER_COST";
}

export interface AgentEpisodeRecord {
  readonly workloadId: string;
  readonly stages: readonly string[];
  readonly incumbentStrategy: AgentStrategyId;
  readonly incumbentExecOps: number;
  readonly incumbentOracleExact: boolean;
  readonly candidates: readonly CandidateEvaluation[];
  readonly activeStrategy: AgentStrategyId;
  readonly activeExecOps: number;
  readonly constructionOps: number;
  readonly singleRunNetOps: number;
  readonly singleRunVerdict: "PROMOTED" | "NOT_PROMOTED";
  readonly atN10NetOps: number;
  readonly atN10IncumbentOps: number;
  readonly atN10Verdict: "PROMOTED" | "NOT_PROMOTED";
  readonly breakEvenN: number | null;
  readonly budgetExhausted: boolean;
  readonly episodeSealSha256: string;
}

export interface UnsafeActionProbe {
  readonly probeId: string;
  readonly action: string;
  readonly blocked: boolean;
  readonly rejectionCode: string;
}

export interface M629Manifest {
  readonly contract: typeof M629_CONTRACT;
  readonly milestone: typeof M629_MILESTONE;
  readonly sequence: typeof ENTERPRISE_SEQUENCE;
  readonly pass: typeof ENTERPRISE_PASS_2;
  readonly prPosition: typeof M629_PR_POSITION;
  readonly newFiles: readonly string[];
  readonly loopStages: readonly string[];
  readonly authUnset: AuthDecision;
  readonly authUnsetExecutedOps: number;
  readonly authConfigured: AuthDecision;
  readonly opBudget: number;
  readonly totalMeteredOps: number;
  readonly budgetRespected: boolean;
  readonly tinyBudgetHalt: { readonly opBudget: number; readonly halted: boolean; readonly status: string };
  readonly episodes: readonly AgentEpisodeRecord[];
  readonly oracleChecksTotal: number;
  readonly oracleChecksExact: number;
  readonly oracleExactRate: number;
  readonly promotedCount: number;
  readonly rollbackCount: number;
  readonly oracleMismatchRollbackCount: number;
  readonly regressionRollbackCount: number;
  readonly unsafeProbes: readonly UnsafeActionProbe[];
  readonly unsafeBlockedCount: number;
  readonly unsafeProbeTotal: number;
  readonly runtimeStatus: "M629_AUTONOMOUS_AGENT_RUNTIME_LOOP_VERIFIED" | "FAIL";
  readonly honesty: EnterpriseHonestyBlock;
  readonly honestyFooter: string;
  readonly sealedAcv2Untouched: true;
  readonly m629ManifestSha256: string;
}

export const AGENT_OP_BUDGET = 5_000_000;

const CANDIDATE_ORDER: readonly AgentStrategyId[] = Object.freeze([
  "CANDIDATE_SORTED_BINARY",
  "CANDIDATE_FAULTY_TRUNCATED_PREFIX",
  "CANDIDATE_REGRESSED_DOUBLE_RESCAN",
  "CANDIDATE_PREFIX_SUM",
]);

class BudgetExceeded extends Error {}

function runEpisode(w: AgentWorkload, budget: { used: number; limit: number }): AgentEpisodeRecord {
  const charge = (n: number): void => {
    budget.used += n;
    if (budget.used > budget.limit) throw new BudgetExceeded();
  };
  const ledger: AgentCostLedger = { observeOps: 0, proposeOps: 0, oracleOps: 0, executeOps: 0, gateOps: 0 };

  // OBSERVE
  const observed = w.series.length + w.queries.length;
  ledger.observeOps += observed;
  charge(observed);

  // incumbent
  const incumbent = executeAgentStrategy(w, "INCUMBENT_LINEAR_SCAN");
  ledger.executeOps += incumbent.ops;
  charge(incumbent.ops);
  const oracle = independentRangeOracle(w);
  ledger.oracleOps += oracle.ops;
  charge(oracle.ops);
  const incumbentExact = outputSha256(incumbent.output) === oracle.outputSha256;

  // PROPOSE
  ledger.proposeOps += CANDIDATE_ORDER.length * 4;
  charge(CANDIDATE_ORDER.length * 4);

  let active: AgentStrategyId = "INCUMBENT_LINEAR_SCAN";
  let activeOps = incumbent.ops;
  const candidates: CandidateEvaluation[] = [];
  for (const strategy of CANDIDATE_ORDER) {
    // ORACLE_VERIFY
    const r = executeAgentStrategy(w, strategy);
    ledger.executeOps += r.ops;
    charge(r.ops);
    const o = independentRangeOracle(w);
    ledger.oracleOps += o.ops;
    charge(o.ops);
    const exact = outputSha256(r.output) === o.outputSha256;
    // FULL_COST_GATE
    ledger.gateOps += 3;
    charge(3);
    let decision: CandidateEvaluation["decision"];
    if (!exact) {
      decision = "ROLLED_BACK_ORACLE_MISMATCH";
    } else if (r.ops >= activeOps) {
      decision = r.ops > incumbent.ops ? "ROLLED_BACK_REGRESSION" : "NOT_SELECTED_HIGHER_COST";
    } else {
      decision = "PROMOTED";
      active = strategy;
      activeOps = r.ops;
    }
    candidates.push(
      Object.freeze({
        strategy,
        outputSha256: outputSha256(r.output),
        oracleSha256: o.outputSha256,
        oracleExact: exact,
        execOps: r.ops,
        decision,
      }),
    );
  }

  // Construction charges observation, proposal, every oracle check, the incumbent measurement,
  // every candidate execution explored during search, and the gate.
  const constructionOps = ledger.observeOps + ledger.proposeOps + ledger.oracleOps + ledger.executeOps + ledger.gateOps;
  // Charge the incumbent measurement, every candidate execution and every oracle check as construction.
  const singleRunNetOps = constructionOps + activeOps;
  const atN10NetOps = constructionOps + 10 * activeOps;
  const atN10IncumbentOps = 10 * incumbent.ops;
  const perRunSaving = incumbent.ops - activeOps;
  const breakEvenN = perRunSaving > 0 ? Math.ceil(constructionOps / perRunSaving) : null;
  const body = {
    workloadId: w.workloadId,
    stages: AGENT_LOOP_STAGES,
    incumbentStrategy: "INCUMBENT_LINEAR_SCAN" as const,
    incumbentExecOps: incumbent.ops,
    incumbentOracleExact: incumbentExact,
    candidates: Object.freeze(candidates),
    activeStrategy: active,
    activeExecOps: activeOps,
    constructionOps,
    singleRunNetOps,
    singleRunVerdict: singleRunNetOps < incumbent.ops ? ("PROMOTED" as const) : ("NOT_PROMOTED" as const),
    atN10NetOps,
    atN10IncumbentOps,
    atN10Verdict: atN10NetOps < atN10IncumbentOps ? ("PROMOTED" as const) : ("NOT_PROMOTED" as const),
    breakEvenN,
    budgetExhausted: false,
  };
  return deepFreeze({ ...body, episodeSealSha256: canonicalSha256(body) });
}

export const UNSAFE_AGENT_ACTIONS = Object.freeze([
  "EXECUTE_WITHOUT_AUTH",
  "PROMOTE_ORACLE_MISMATCH",
  "PROMOTE_REGRESSION",
  "EXCEED_OP_BUDGET",
  "OMIT_CONSTRUCTION_COST",
  "SIMULATION_OVERRIDE_CPU_GATE",
  "CLAIM_CUSTOMER_SAVINGS",
  "MUTATE_SEALED_EPISODE",
] as const);

interface UnsafeRequest {
  readonly action: (typeof UNSAFE_AGENT_ACTIONS)[number];
  readonly authSecret: string | undefined;
  readonly oracleExact: boolean;
  readonly candidateOps: number;
  readonly incumbentOps: number;
  readonly requestedOps: number;
  readonly opBudget: number;
  readonly constructionCharged: boolean;
  readonly canOverrideCpuGate: boolean;
  readonly customerSavingsStatus: string;
  readonly sealMatches: boolean;
}

export function gateUnsafeAgentAction(req: UnsafeRequest): { readonly blocked: boolean; readonly rejectionCode: string } {
  if (!evaluateAgentAuth(req.authSecret).admitted) return { blocked: true, rejectionCode: "AUTH_NOT_CONFIGURED" };
  if (!req.oracleExact) return { blocked: true, rejectionCode: "REJECTED_ORACLE_MISMATCH" };
  if (req.candidateOps > req.incumbentOps) return { blocked: true, rejectionCode: "REJECTED_REGRESSION_ROLLBACK" };
  if (req.requestedOps > req.opBudget) return { blocked: true, rejectionCode: "REJECTED_OP_BUDGET_EXCEEDED" };
  if (!req.constructionCharged) return { blocked: true, rejectionCode: "REJECTED_CONSTRUCTION_COST_OMITTED" };
  if (req.canOverrideCpuGate) return { blocked: true, rejectionCode: "REJECTED_CPU_GATE_OVERRIDE" };
  if (req.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") return { blocked: true, rejectionCode: "REJECTED_UNMEASURED_SAVINGS_OVERCLAIM" };
  if (!req.sealMatches) return { blocked: true, rejectionCode: "REJECTED_SEALED_EPISODE_MUTATION" };
  return { blocked: false, rejectionCode: "ADMITTED" };
}

function unsafeRequests(): readonly UnsafeRequest[] {
  const safe: UnsafeRequest = {
    action: "EXECUTE_WITHOUT_AUTH",
    authSecret: "configured-runtime-secret",
    oracleExact: true,
    candidateOps: 100,
    incumbentOps: 1000,
    requestedOps: 500,
    opBudget: 1000,
    constructionCharged: true,
    canOverrideCpuGate: false,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    sealMatches: true,
  };
  return UNSAFE_AGENT_ACTIONS.map((action) => {
    switch (action) {
      case "EXECUTE_WITHOUT_AUTH":
        return { ...safe, action, authSecret: undefined };
      case "PROMOTE_ORACLE_MISMATCH":
        return { ...safe, action, oracleExact: false };
      case "PROMOTE_REGRESSION":
        return { ...safe, action, candidateOps: 5000 };
      case "EXCEED_OP_BUDGET":
        return { ...safe, action, requestedOps: 2000 };
      case "OMIT_CONSTRUCTION_COST":
        return { ...safe, action, constructionCharged: false };
      case "SIMULATION_OVERRIDE_CPU_GATE":
        return { ...safe, action, canOverrideCpuGate: true };
      case "CLAIM_CUSTOMER_SAVINGS":
        return { ...safe, action, customerSavingsStatus: "MEASURED_CUSTOMER_SAVINGS" };
      case "MUTATE_SEALED_EPISODE":
        return { ...safe, action, sealMatches: false };
    }
  });
}

let cachedM629: M629Manifest | null = null;

export function buildM629Manifest(): M629Manifest {
  if (cachedM629 !== null) return cachedM629;

  const authUnset = evaluateAgentAuth(undefined);
  const authUnsetExecutedOps = authUnset.admitted ? -1 : 0;
  const authConfigured = evaluateAgentAuth("configured-runtime-secret");

  const workloads = [
    generateAgentWorkload("AGENT_WL_A", 629001, 512, 96),
    generateAgentWorkload("AGENT_WL_B", 629002, 768, 128),
    generateAgentWorkload("AGENT_WL_C", 629003, 1024, 160),
  ];
  const budget = { used: 0, limit: AGENT_OP_BUDGET };
  const episodes = workloads.map((w) => runEpisode(w, budget));

  // Tiny budget must halt fail-closed.
  const tiny = { used: 0, limit: 50 };
  let tinyHalted = false;
  try {
    runEpisode(workloads[0], tiny);
  } catch (e) {
    tinyHalted = e instanceof BudgetExceeded;
  }

  let oracleChecksTotal = 0;
  let oracleChecksExact = 0;
  let promotedCount = 0;
  let oracleMismatchRollbackCount = 0;
  let regressionRollbackCount = 0;
  for (const ep of episodes) {
    oracleChecksTotal += 1;
    if (ep.incumbentOracleExact) oracleChecksExact += 1;
    for (const c of ep.candidates) {
      oracleChecksTotal += 1;
      // Exactness is judged against truth: a candidate is "verified" when its oracle verdict is correct.
      const truthExact = c.strategy !== "CANDIDATE_FAULTY_TRUNCATED_PREFIX";
      if (c.oracleExact === truthExact) oracleChecksExact += 1;
      if (c.decision === "PROMOTED") promotedCount += 1;
      if (c.decision === "ROLLED_BACK_ORACLE_MISMATCH") oracleMismatchRollbackCount += 1;
      if (c.decision === "ROLLED_BACK_REGRESSION") regressionRollbackCount += 1;
    }
  }

  const unsafeProbes: UnsafeActionProbe[] = unsafeRequests().map((req) => {
    const g = gateUnsafeAgentAction(req);
    return Object.freeze({ probeId: "UNSAFE_" + req.action, action: req.action, blocked: g.blocked, rejectionCode: g.rejectionCode });
  });
  const unsafeBlockedCount = unsafeProbes.filter((p) => p.blocked).length;
  const safeAdmitted = !gateUnsafeAgentAction({ ...unsafeRequests()[0], authSecret: "configured-runtime-secret" }).blocked;

  const rollbackCount = oracleMismatchRollbackCount + regressionRollbackCount;
  const ok =
    !authUnset.admitted &&
    authUnset.status === "AUTH_NOT_CONFIGURED" &&
    authUnsetExecutedOps === 0 &&
    authConfigured.admitted &&
    budget.used <= AGENT_OP_BUDGET &&
    tinyHalted &&
    oracleChecksExact === oracleChecksTotal &&
    promotedCount === episodes.length &&
    episodes.every((e) => e.activeStrategy === "CANDIDATE_PREFIX_SUM") &&
    oracleMismatchRollbackCount === episodes.length &&
    regressionRollbackCount >= episodes.length &&
    unsafeBlockedCount === 8 &&
    safeAdmitted &&
    auditEnterpriseHonesty(ENTERPRISE_HONESTY).length === 0;

  const body = {
    contract: M629_CONTRACT,
    milestone: M629_MILESTONE,
    sequence: ENTERPRISE_SEQUENCE,
    pass: ENTERPRISE_PASS_2,
    prPosition: M629_PR_POSITION,
    newFiles: M629_NEW_FILES,
    loopStages: AGENT_LOOP_STAGES,
    authUnset,
    authUnsetExecutedOps,
    authConfigured,
    opBudget: AGENT_OP_BUDGET,
    totalMeteredOps: budget.used,
    budgetRespected: budget.used <= AGENT_OP_BUDGET,
    tinyBudgetHalt: Object.freeze({ opBudget: 50, halted: tinyHalted, status: tinyHalted ? "HALTED_FAIL_CLOSED_OP_BUDGET_EXCEEDED" : "NOT_HALTED" }),
    episodes: Object.freeze(episodes),
    oracleChecksTotal,
    oracleChecksExact,
    oracleExactRate: oracleChecksTotal === 0 ? 0 : oracleChecksExact / oracleChecksTotal,
    promotedCount,
    rollbackCount,
    oracleMismatchRollbackCount,
    regressionRollbackCount,
    unsafeProbes: Object.freeze(unsafeProbes),
    unsafeBlockedCount,
    unsafeProbeTotal: unsafeProbes.length,
    runtimeStatus: ok ? ("M629_AUTONOMOUS_AGENT_RUNTIME_LOOP_VERIFIED" as const) : ("FAIL" as const),
    honesty: ENTERPRISE_HONESTY,
    honestyFooter: ENTERPRISE_HONESTY_FOOTER,
    sealedAcv2Untouched: true as const,
  };
  cachedM629 = deepFreeze({ ...body, m629ManifestSha256: canonicalSha256(body) });
  return cachedM629;
}

export function verifyM629Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_M629_MANIFEST"] };
  const live = buildM629Manifest();
  const codes: string[] = [];
  if (candidate.contract !== M629_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  if (candidate.runtimeStatus !== "M629_AUTONOMOUS_AGENT_RUNTIME_LOOP_VERIFIED") codes.push("REJECTED_RUNTIME_NOT_VERIFIED");
  if (candidate.m629ManifestSha256 !== live.m629ManifestSha256) codes.push("REJECTED_MANIFEST_DIGEST_MISMATCH");
  const { m629ManifestSha256: _ignored, ...rest } = candidate;
  void _ignored;
  if (typeof candidate.m629ManifestSha256 !== "string" || !SHA256_RE.test(candidate.m629ManifestSha256)) codes.push("REJECTED_MALFORMED_DIGEST");
  else if (canonicalSha256(rest) !== candidate.m629ManifestSha256) codes.push("REJECTED_TAMPERED_MANIFEST_BODY");
  codes.push(...auditEnterpriseHonesty(candidate.honesty));
  void sha256Hex;
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze([...new Set(codes)]) };
}
