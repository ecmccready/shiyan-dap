/**
 * aethel.execution/1 — certification bundle builder for gates E1-E8 (M172, Generalization v1).
 *
 * Zero silent downgrades: a gate that is not PASS forces certified = false.
 * Deterministic: the certification hash covers deterministic content only; wall-clock telemetry is
 * reported separately and excluded from certificationBundleSha256.
 */
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { evaluateScp4dOracle } from "../scp4d-hw-proof/oracle";
import { toTetrixOracleProgram } from "../sierpinski-tetrix";
import {
  CPU_FAMILY_IDS,
  EXECUTION_PROTOCOL_VERSION,
  EXECUTION_STAGES,
  HARDWARE_BOUNDARY,
  VIRTUAL_FAMILY_IDS,
  VIRTUAL_REGIMES,
  deepFreeze,
  hashOf,
  type CpuFamilyId,
  type DeclaredWorkload,
  type ExecutionObjective,
  type ProviderClass,
  type VirtualFamilyId,
  type VirtualRegime,
} from "./contract";
import { tetrixWorkloadForRegime } from "./characterizer";
import { listStrategies } from "./adapter";
import { runExecutionProtocol } from "./protocol";
import { stageTraceIsCanonical, verifyReceiptSeal, type ExecutionReceipt } from "./receipt";
import { WorkspaceASelfEngine } from "./workspace-a-self";

export type GateStatus = "PASS" | "FAIL" | "SKIPPED";

export interface ExecutionGateVerdict {
  readonly gateId: "E1" | "E2" | "E3" | "E4" | "E5" | "E6" | "E7" | "E8";
  readonly label: string;
  readonly status: GateStatus;
  readonly detail: string;
}

export interface RoundComparisonRow {
  readonly workloadId: string;
  readonly familyId: string;
  readonly providerClass: ProviderClass;
  readonly objective: ExecutionObjective;
  readonly round1StrategyId: string;
  readonly round1Verified: boolean;
  readonly round1Outcomes: number;
  readonly round1TotalComputeCost: number;
  readonly round1Metric: number;
  readonly round1Latency: number;
  readonly round2StrategyId: string;
  readonly round2SelectionSource: string;
  readonly round2Verified: boolean;
  readonly round2Outcomes: number;
  readonly round2TotalComputeCost: number;
  readonly round2Metric: number;
  readonly round2Latency: number;
  readonly metricImprovedOrEqual: boolean;
  readonly exhaustiveBestStrategyId: string;
  readonly exhaustiveBestMetric: number;
  readonly round2MatchesExhaustiveBest: boolean;
}

export interface SealedStackCheck {
  readonly script: string;
  readonly expectedPrefix: string;
  readonly observedSha256: string;
  readonly status: string;
  readonly ok: boolean;
}

export interface ExecutionProtocolCertificationBundle {
  readonly contractVersion: typeof EXECUTION_PROTOCOL_VERSION;
  readonly certified: boolean;
  readonly passedGateCount: number;
  readonly totalGateCount: 8;
  readonly gates: readonly ExecutionGateVerdict[];
  readonly stageOrder: readonly string[];
  readonly roundComparison: readonly RoundComparisonRow[];
  readonly substrateGuardProofs: readonly { readonly scenario: string; readonly expectedAllowed: boolean; readonly allowed: boolean; readonly code: string; readonly ok: boolean }[];
  readonly policyRejectionProofs: readonly { readonly scenario: string; readonly accepted: boolean; readonly reason: string; readonly policyUnchanged: boolean; readonly ok: boolean }[];
  readonly persistenceProof: {
    readonly serializedPolicySha256: string;
    readonly coldRestartPolicySha256: string;
    readonly coldRestartMatches: boolean;
    readonly tamperedPolicyRejected: boolean;
    readonly tamperReason: string;
    readonly round2SelectionsIdenticalAfterColdRestart: boolean;
  };
  readonly sealedStackChecks: readonly SealedStackCheck[];
  readonly hardwareBoundary: typeof HARDWARE_BOUNDARY;
  readonly deterministicPayloadSha256: string;
  readonly certificationBundleSha256: string;
  readonly telemetry: { readonly totalWallClockMs: number; readonly note: string };
}

const COST: ExecutionObjective = "verified_outcomes_per_total_compute_cost";

function cpuWorkload(family: CpuFamilyId, suffix: string): DeclaredWorkload {
  const size = family === "int-sort" ? 4000 : family === "int-matmul" || family === "int-gram" ? 64 : 192;
  return {
    workloadId: "cpu-" + family + "-" + suffix,
    familyId: family,
    providerClass: "CPU_LIVE",
    objective: COST,
    problemSize: size,
    determinismSeed: 1720 + CPU_FAMILY_IDS.indexOf(family),
    ...(family === "int-sort" ? { distribution: "uniform" as const } : {}),
  };
}

function virtualWorkload(family: VirtualFamilyId, regime: VirtualRegime, objective: ExecutionObjective): DeclaredWorkload {
  return {
    workloadId: "virtual-" + family + "-" + regime + "-" + (objective === COST ? "cost" : "latency"),
    familyId: family,
    providerClass: "VIRTUAL_RESEARCH_SIMULATION_ONLY",
    objective,
    problemSize: 256,
    determinismSeed: 9101,
    regime,
  };
}

interface RunRecord {
  readonly receipt: ExecutionReceipt;
  readonly traceOk: boolean;
}

function runExplicit(engine: WorkspaceASelfEngine, declared: DeclaredWorkload, strategyId: string, round: number): RunRecord | null {
  const res = runExecutionProtocol({ declared, round, mode: "EXPLICIT", explicitStrategyId: strategyId, engine, updatePolicy: false });
  if (!res.ok || !res.receipt) return null;
  return { receipt: res.receipt, traceOk: stageTraceIsCanonical(res.stageTrace) };
}

function betterReceipt(objective: ExecutionObjective, a: ExecutionReceipt, b: ExecutionReceipt): boolean {
  if (objective === "min_critical_path_latency") {
    if (a.latencyMetric !== b.latencyMetric) return a.latencyMetric < b.latencyMetric;
    if (a.totalComputeCost !== b.totalComputeCost) return a.totalComputeCost < b.totalComputeCost;
  } else {
    if (a.verifiedUsefulOutcomesPerTotalComputeCost !== b.verifiedUsefulOutcomesPerTotalComputeCost) {
      return a.verifiedUsefulOutcomesPerTotalComputeCost > b.verifiedUsefulOutcomesPerTotalComputeCost;
    }
    if (a.totalComputeCost !== b.totalComputeCost) return a.totalComputeCost < b.totalComputeCost;
  }
  return a.selectedStrategyId < b.selectedStrategyId;
}

interface SuiteRun {
  readonly allReceipts: readonly ExecutionReceipt[];
  readonly allTracesCanonical: boolean;
  readonly round1: ReadonlyMap<string, ExecutionReceipt>;
  readonly round2: ReadonlyMap<string, ExecutionReceipt>;
  readonly round2AfterColdRestart: ReadonlyMap<string, ExecutionReceipt>;
  readonly exhaustiveBest: ReadonlyMap<string, ExecutionReceipt>;
  readonly declared: readonly DeclaredWorkload[];
  readonly explorationByWorkload: ReadonlyMap<string, readonly ExecutionReceipt[]>;
  readonly serialized: string;
  readonly serializedPolicySha256: string;
  readonly coldRestartPolicySha256: string;
  readonly tamperedPolicyRejected: boolean;
  readonly tamperReason: string;
  readonly policyBeforeInjection: string;
  readonly injectionOutcomes: readonly { scenario: string; accepted: boolean; reason: string; policyUnchanged: boolean }[];
  readonly guardProofs: readonly { scenario: string; expectedAllowed: boolean; allowed: boolean; code: string; ok: boolean }[];
  readonly warmEngine: WorkspaceASelfEngine;
}

function declaredSuite(): DeclaredWorkload[] {
  const out: DeclaredWorkload[] = [];
  for (const f of CPU_FAMILY_IDS) out.push(cpuWorkload(f, "cost"));
  for (const regime of VIRTUAL_REGIMES) {
    for (const f of VIRTUAL_FAMILY_IDS) out.push(virtualWorkload(f, regime, COST));
  }
  for (const regime of VIRTUAL_REGIMES) {
    for (const f of VIRTUAL_FAMILY_IDS) out.push(virtualWorkload(f, regime, "min_critical_path_latency"));
  }
  return out;
}

function runSuite(): SuiteRun {
  const declared = declaredSuite();
  const cold = new WorkspaceASelfEngine();
  const allReceipts: ExecutionReceipt[] = [];
  let allTracesCanonical = true;
  const round1 = new Map<string, ExecutionReceipt>();
  const explorationByWorkload = new Map<string, ExecutionReceipt[]>();
  const exhaustiveBest = new Map<string, ExecutionReceipt>();

  // Round 1: cold-start baseline selection, then explicit exploration of every candidate strategy.
  for (const d of declared) {
    const base = runExecutionProtocol({ declared: d, round: 1, mode: "COLD_BASELINE", engine: cold, updatePolicy: false });
    if (!base.ok || !base.receipt || !base.profile) throw new Error("round 1 baseline failed for " + d.workloadId);
    allTracesCanonical = allTracesCanonical && stageTraceIsCanonical(base.stageTrace);
    round1.set(d.workloadId, base.receipt);
    allReceipts.push(base.receipt);
    const explored: ExecutionReceipt[] = [];
    for (const c of listStrategies(base.profile)) {
      const r = runExplicit(cold, d, c.strategyId, 1);
      if (!r) throw new Error("exploration failed for " + d.workloadId + " / " + c.strategyId);
      allTracesCanonical = allTracesCanonical && r.traceOk;
      explored.push(r.receipt);
      allReceipts.push(r.receipt);
    }
    explorationByWorkload.set(d.workloadId, explored);
    let best: ExecutionReceipt | null = null;
    for (const r of explored) {
      if (!r.verified) continue;
      if (!best || betterReceipt(d.objective, r, best)) best = r;
    }
    if (!best) throw new Error("no verified candidate for " + d.workloadId);
    exhaustiveBest.set(d.workloadId, best);
  }

  // COMMIT -> GENERALIZE -> RECURSE (self()) from verified exploration receipts only.
  const explorationReceipts = [...explorationByWorkload.values()].flat();
  cold.commitGeneralizeRecurse(explorationReceipts);

  // Negative policy updates: injected unverified / corrupted receipts must never change the policy.
  const policyBeforeInjection = cold.policySha256();
  const sample = explorationReceipts.find((r) => r.providerClass === "CPU_LIVE" && r.verified) as ExecutionReceipt;
  const virtualSample = explorationReceipts.find((r) => r.providerClass === "VIRTUAL_RESEARCH_SIMULATION_ONLY" && r.verified) as ExecutionReceipt;
  const injected: { scenario: string; receipt: ExecutionReceipt }[] = [
    { scenario: "unverified_receipt_flag_false", receipt: { ...sample, verified: false } },
    { scenario: "corrupted_output_hash_unsealed", receipt: { ...sample, outputSha256: "f".repeat(64) } },
    { scenario: "corrupted_metric_resealed_but_unverified", receipt: reseal({ ...sample, verified: false, verifiedUsefulOutcomesPerTotalComputeCost: 1e9 }) },
    { scenario: "resealed_cpu_output_oracle_mismatch", receipt: reseal({ ...sample, outputSha256: "e".repeat(64) }) },
    { scenario: "virtual_receipt_trace_truncated", receipt: reseal({ ...virtualSample, stageTrace: virtualSample.stageTrace.slice(0, 8) }) },
    { scenario: "negative_cost_receipt", receipt: reseal({ ...sample, totalComputeCost: -1 }) },
  ];
  const injectionOutcomes = injected.map((inj) => {
    const before = cold.policySha256();
    const [outcome] = cold.commitGeneralizeRecurse([inj.receipt]);
    const after = cold.policySha256();
    return { scenario: inj.scenario, accepted: outcome.accepted, reason: outcome.reason, policyUnchanged: before === after };
  });

  // Persistence: serialize, tamper, cold restart into a brand-new engine.
  const serialized = cold.serializePolicyState();
  const serializedPolicySha256 = cold.policySha256();
  const tampered = serialized.replace(/"totalComputeCost": (d+)/, (_m, n: string) => '"totalComputeCost": ' + String(Number(n) + 1));
  const tamperResult = WorkspaceASelfEngine.deserializePolicyState(tampered === serialized ? serialized.replace("generation", "generatioN") : tampered);
  let restartRefusedTamper = false;
  try {
    WorkspaceASelfEngine.coldRestart(tampered === serialized ? serialized + "x" : tampered);
  } catch {
    restartRefusedTamper = true;
  }
  const warm = WorkspaceASelfEngine.coldRestart(serialized);
  const coldRestartPolicySha256 = warm.policySha256();

  // Round 2: warm self() selection on the cold-restarted engine.
  const round2 = new Map<string, ExecutionReceipt>();
  for (const d of declared) {
    const res = runExecutionProtocol({ declared: d, round: 2, mode: "POLICY", engine: warm, updatePolicy: true });
    if (!res.ok || !res.receipt) throw new Error("round 2 failed for " + d.workloadId);
    allTracesCanonical = allTracesCanonical && stageTraceIsCanonical(res.stageTrace);
    round2.set(d.workloadId, res.receipt);
    allReceipts.push(res.receipt);
  }

  // Second independent cold restart to prove identical Round 2 selections.
  const warm2 = WorkspaceASelfEngine.coldRestart(serialized);
  const round2AfterColdRestart = new Map<string, ExecutionReceipt>();
  for (const d of declared) {
    const res = runExecutionProtocol({ declared: d, round: 2, mode: "POLICY", engine: warm2, updatePolicy: true });
    if (!res.ok || !res.receipt) throw new Error("round 2 restart failed for " + d.workloadId);
    round2AfterColdRestart.set(d.workloadId, res.receipt);
  }

  // Substrate boundary guard negative tests.
  const guardEngine = new WorkspaceASelfEngine();
  const cpuDecl = cpuWorkload("int-matmul", "guard");
  const virtDecl = virtualWorkload("tetrix_cavity_hubbed", "relational", COST);
  const guardCases: { scenario: string; declared: DeclaredWorkload; requested?: ProviderClass; expectedAllowed: boolean }[] = [
    { scenario: "cpu_live_declared_routed_to_virtual_research", declared: cpuDecl, requested: "VIRTUAL_RESEARCH_SIMULATION_ONLY", expectedAllowed: false },
    { scenario: "virtual_research_declared_routed_to_cpu_live", declared: virtDecl, requested: "CPU_LIVE", expectedAllowed: false },
    { scenario: "virtual_research_claimed_as_live_customer_execution", declared: { ...virtDecl, claimedAsLiveCustomerExecution: true }, expectedAllowed: false },
    { scenario: "cpu_live_declared_with_virtual_provider_class", declared: { ...cpuDecl, providerClass: "VIRTUAL_RESEARCH_SIMULATION_ONLY" }, expectedAllowed: false },
    { scenario: "cpu_live_normal_route", declared: cpuDecl, expectedAllowed: true },
    { scenario: "virtual_research_normal_route_evidence_only", declared: virtDecl, expectedAllowed: true },
  ];
  const guardProofs = guardCases.map((g) => {
    const res = runExecutionProtocol({ declared: g.declared, round: 1, mode: "COLD_BASELINE", engine: guardEngine, updatePolicy: false, ...(g.requested ? { requestedProviderClass: g.requested } : {}) });
    const allowed = res.ok;
    const code = allowed ? "ALLOWED" : (res.rejectionCode ?? "REJECTED");
    const evidenceOnly = !allowed || res.receipt === null || g.declared.providerClass !== "VIRTUAL_RESEARCH_SIMULATION_ONLY" || (res.receipt.liveCustomerEligible === false && res.receipt.researchEvidenceOnly === true);
    return { scenario: g.scenario, expectedAllowed: g.expectedAllowed, allowed, code, ok: allowed === g.expectedAllowed && evidenceOnly };
  });

  return {
    allReceipts,
    allTracesCanonical,
    round1,
    round2,
    round2AfterColdRestart,
    exhaustiveBest,
    declared,
    explorationByWorkload,
    serialized,
    serializedPolicySha256,
    coldRestartPolicySha256,
    tamperedPolicyRejected: !tamperResult.ok && restartRefusedTamper,
    tamperReason: tamperResult.ok ? "tamper_not_detected" : tamperResult.reason,
    policyBeforeInjection,
    injectionOutcomes,
    guardProofs,
    warmEngine: warm,
  };
}

function reseal(r: ExecutionReceipt): ExecutionReceipt {
  const { receiptSha256: _old, telemetry, ...rest } = r;
  void _old;
  const core = { ...rest };
  const payload: Record<string, unknown> = {};
  for (const k of Object.keys(core)) payload[k] = (core as unknown as Record<string, unknown>)[k];
  return deepFreeze({ ...core, telemetry, receiptSha256: hashOf(payload) });
}

function runJsonScript(script: string): Record<string, unknown> {
  const out = execFileSync(process.execPath, [...process.execArgv, script, "--json"], {
    cwd: resolve(__dirname, "../../.."),
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
  return JSON.parse(out) as Record<string, unknown>;
}

function sealedStackChecks(): SealedStackCheck[] {
  const specs = [
    { script: "scripts/check-v15-virtual-sufficiency.ts", key: "certificationBundleSha256", prefix: "1568b0c7", statusKey: "certified" },
    { script: "scripts/check-sierpinski-tetrix-fabric.ts", key: "bundleSha256", prefix: "0f25c0bd", statusKey: "overallStatus" },
    { script: "scripts/check-tetrahedral-compute-fabric.ts", key: "bundleSha256", prefix: "822f611f", statusKey: "overallStatus" },
  ];
  return specs.map((s) => {
    try {
      const j = runJsonScript(s.script);
      const observed = typeof j[s.key] === "string" ? (j[s.key] as string) : "";
      const st = j[s.statusKey];
      const status = typeof st === "boolean" ? (st ? "certified" : "not_certified") : String(st);
      const ok = observed.startsWith(s.prefix) && (st === true || st === "PASS");
      return { script: s.script, expectedPrefix: s.prefix, observedSha256: observed, status, ok };
    } catch (err) {
      return { script: s.script, expectedPrefix: s.prefix, observedSha256: "", status: "ERROR: " + (err instanceof Error ? err.message.slice(0, 160) : "unknown"), ok: false };
    }
  });
}

export function buildExecutionProtocolCertification(): ExecutionProtocolCertificationBundle {
  const t0 = Date.now();
  const suite = runSuite();
  const gates: ExecutionGateVerdict[] = [];

  // E1
  const e1Count = suite.allReceipts.length;
  const e1Ok = suite.allTracesCanonical && suite.allReceipts.every((r) => stageTraceIsCanonical(r.stageTrace) && verifyReceiptSeal(r));
  gates.push({
    gateId: "E1",
    label: "Canonical 9-stage protocol order enforcement",
    status: e1Ok ? "PASS" : "FAIL",
    detail: e1Count + " receipts; every stageTrace equals " + EXECUTION_STAGES.join(" -> ") + " and every receipt seal verifies: " + String(e1Ok),
  });

  // E2
  const cpuRows: string[] = [];
  let e2Ok = true;
  for (const f of CPU_FAMILY_IDS) {
    const id = "cpu-" + f + "-cost";
    const explored = suite.explorationByWorkload.get(id) ?? [];
    const strategies = explored.map((r) => r.selectedStrategyId);
    const ok = explored.length >= 2 && explored.every((r) => r.verified && r.providerClass === "CPU_LIVE" && verifyReceiptSeal(r) && r.outputSha256 === r.oracleSha256);
    e2Ok = e2Ok && ok;
    cpuRows.push(f + " [" + strategies.join(", ") + "] " + (ok ? "verified" : "FAILED"));
  }
  gates.push({
    gateId: "E2",
    label: "Live CPU/BYOB Generalization across all 5 customer families",
    status: e2Ok ? "PASS" : "FAIL",
    detail: cpuRows.join("; "),
  });

  // E3
  let e3Ok = true;
  let e3Checked = 0;
  const e3Notes: string[] = [];
  for (const regime of VIRTUAL_REGIMES) {
    const workload = tetrixWorkloadForRegime(regime);
    const oracleDigests = {
      FSD: evaluateScp4dOracle("FSD", toTetrixOracleProgram(workload)).digest,
      EDE: evaluateScp4dOracle("EDE", toTetrixOracleProgram(workload)).digest,
    };
    let regimeOk = true;
    let count = 0;
    for (const f of VIRTUAL_FAMILY_IDS) {
      const explored = suite.explorationByWorkload.get("virtual-" + f + "-" + regime + "-cost") ?? [];
      for (const r of explored) {
        count += 1;
        const engine = r.executionDetail.engine === "EDE" ? "EDE" : "FSD";
        const match = r.verified && r.providerClass === "VIRTUAL_RESEARCH_SIMULATION_ONLY" && r.oracleDigest === oracleDigests[engine];
        if (!match) regimeOk = false;
      }
      if (explored.length === 0) regimeOk = false;
    }
    e3Checked += count;
    e3Ok = e3Ok && regimeOk;
    e3Notes.push(regime + " " + count + " runs " + (regimeOk ? "oracle-matched" : "MISMATCH"));
  }
  gates.push({
    gateId: "E3",
    label: "Virtual-silicon / tetrix research provider across all 4 regimes",
    status: e3Ok ? "PASS" : "FAIL",
    detail: e3Checked + " virtual research runs through aethel.execution/1; " + e3Notes.join("; "),
  });

  // E4
  const e4Ok = suite.guardProofs.every((g) => g.ok) && suite.allReceipts.every((r) => (r.providerClass === "CPU_LIVE" ? r.liveCustomerEligible : !r.liveCustomerEligible && r.researchEvidenceOnly));
  gates.push({
    gateId: "E4",
    label: "Strict substrate boundary guard",
    status: e4Ok ? "PASS" : "FAIL",
    detail: suite.guardProofs.map((g) => g.scenario + "=" + g.code).join("; "),
  });

  // E5
  const roundComparison: RoundComparisonRow[] = suite.declared.map((d) => {
    const r1 = suite.round1.get(d.workloadId) as ExecutionReceipt;
    const r2 = suite.round2.get(d.workloadId) as ExecutionReceipt;
    const best = suite.exhaustiveBest.get(d.workloadId) as ExecutionReceipt;
    const improved = r2.verifiedUsefulOutcomesPerTotalComputeCost >= r1.verifiedUsefulOutcomesPerTotalComputeCost;
    const latencyOk = d.objective !== "min_critical_path_latency" || r2.latencyMetric <= r1.latencyMetric;
    return {
      workloadId: d.workloadId,
      familyId: d.familyId,
      providerClass: d.providerClass,
      objective: d.objective,
      round1StrategyId: r1.selectedStrategyId,
      round1Verified: r1.verified,
      round1Outcomes: r1.verifiedUsefulOutcomes,
      round1TotalComputeCost: r1.totalComputeCost,
      round1Metric: r1.verifiedUsefulOutcomesPerTotalComputeCost,
      round1Latency: r1.latencyMetric,
      round2StrategyId: r2.selectedStrategyId,
      round2SelectionSource: r2.selectionSource,
      round2Verified: r2.verified,
      round2Outcomes: r2.verifiedUsefulOutcomes,
      round2TotalComputeCost: r2.totalComputeCost,
      round2Metric: r2.verifiedUsefulOutcomesPerTotalComputeCost,
      round2Latency: r2.latencyMetric,
      metricImprovedOrEqual: improved && latencyOk,
      exhaustiveBestStrategyId: best.selectedStrategyId,
      exhaustiveBestMetric: best.verifiedUsefulOutcomesPerTotalComputeCost,
      round2MatchesExhaustiveBest: r2.selectedStrategyId === best.selectedStrategyId,
    };
  });
  const injectionsOk = suite.injectionOutcomes.every((o) => !o.accepted && o.policyUnchanged);
  const strictImprovement = roundComparison.filter((r) => r.objective === COST && r.round2Metric > r.round1Metric).length;
  const e5Ok =
    roundComparison.every((r) => r.metricImprovedOrEqual && r.round2Verified && r.round1Verified && r.round2MatchesExhaustiveBest && r.round2SelectionSource === "RECURSED_POLICY") &&
    strictImprovement > 0 &&
    injectionsOk;
  gates.push({
    gateId: "E5",
    label: "Recursive self() improvement from verified committed receipts only",
    status: e5Ok ? "PASS" : "FAIL",
    detail:
      roundComparison.length + " workloads; " + strictImprovement + " strict cost-metric improvements Round 1 -> Round 2; all Round 2 selections match exhaustive verified optimum: " +
      String(roundComparison.every((r) => r.round2MatchesExhaustiveBest)) + "; injected unverified/corrupted receipts rejected: " + String(injectionsOk),
  });

  // E6
  const selectionsIdentical = suite.declared.every((d) => {
    const a = suite.round2.get(d.workloadId) as ExecutionReceipt;
    const b = suite.round2AfterColdRestart.get(d.workloadId) as ExecutionReceipt;
    return a.selectedStrategyId === b.selectedStrategyId && a.receiptSha256 === b.receiptSha256;
  });
  const e6Ok = suite.serializedPolicySha256 === suite.coldRestartPolicySha256 && suite.tamperedPolicyRejected && selectionsIdentical;
  gates.push({
    gateId: "E6",
    label: "Deterministic policy persistence and cold restart",
    status: e6Ok ? "PASS" : "FAIL",
    detail: "serialized policySha256=" + suite.serializedPolicySha256.slice(0, 16) + " coldRestart=" + suite.coldRestartPolicySha256.slice(0, 16) + "; tamper rejected=" + String(suite.tamperedPolicyRejected) + " (" + suite.tamperReason + "); Round 2 identical after independent cold restart=" + String(selectionsIdentical),
  });

  // E8 (computed before E7 because E7 hashes the deterministic payload including E8)
  const sealed: SealedStackCheck[] = sealedStackChecks();
  const boundaryOk = suite.allReceipts.every(
    (r) =>
      r.hardwareBoundary.soleLiveSubstrate === "CPU" &&
      r.hardwareBoundary.virtualSiliconMode === "SIMULATION_ONLY" &&
      r.hardwareBoundary.physicalBoardStatus === "needs real board" &&
      r.hardwareBoundary.physicalHardwareExcludedFromAcceptance === true
  );
  const e8Ok = boundaryOk && sealed.length === 3 && sealed.every((s) => s.ok);
  const e8: ExecutionGateVerdict = {
    gateId: "E8",
    label: "V1.5 and sealed-stack compatibility",
    status: e8Ok ? "PASS" : "FAIL",
    detail:
      "hardware boundary carried in " + suite.allReceipts.length + " receipts: " + String(boundaryOk) + "; " +
      sealed.map((s) => s.script.replace("scripts/", "") + "=" + s.observedSha256.slice(0, 8) + "(" + s.status + ")").join("; "),
  };

  // Deterministic payload
  const deterministicCore = {
    contractVersion: EXECUTION_PROTOCOL_VERSION,
    stageOrder: [...EXECUTION_STAGES],
    roundComparison,
    substrateGuardProofs: suite.guardProofs,
    policyRejectionProofs: suite.injectionOutcomes,
    persistence: {
      serializedPolicySha256: suite.serializedPolicySha256,
      coldRestartPolicySha256: suite.coldRestartPolicySha256,
      tamperedPolicyRejected: suite.tamperedPolicyRejected,
      tamperReason: suite.tamperReason,
      round2SelectionsIdenticalAfterColdRestart: selectionsIdentical,
    },
    receiptSeals: suite.allReceipts.map((r) => r.receiptSha256),
    sealedStackChecks: sealed,
    gatesExceptE7: [...gates, e8],
    hardwareBoundary: HARDWARE_BOUNDARY,
  };
  const deterministicPayloadSha256 = hashOf(deterministicCore);

  // E7: repeated full execution in this process produces identical deterministic payload.
  const repeat = runSuite();
  const repeatComparison = suite.declared.map((d) => {
    const a = suite.round2.get(d.workloadId) as ExecutionReceipt;
    const b = repeat.round2.get(d.workloadId) as ExecutionReceipt;
    return a.receiptSha256 === b.receiptSha256;
  });
  const repeatReceipts = repeat.allReceipts.map((r) => r.receiptSha256);
  const firstReceipts = suite.allReceipts.map((r) => r.receiptSha256);
  const e7Ok =
    repeat.serializedPolicySha256 === suite.serializedPolicySha256 &&
    repeatReceipts.length === firstReceipts.length &&
    repeatReceipts.every((h, i) => h === firstReceipts[i]) &&
    repeatComparison.every(Boolean);
  const e7: ExecutionGateVerdict = {
    gateId: "E7",
    label: "Cross-run determinism",
    status: e7Ok ? "PASS" : "FAIL",
    detail: "repeated full execution reproduced " + firstReceipts.length + " receipt seals and policySha256 bit-exact: " + String(e7Ok),
  };

  const allGates = [...gates, e7, e8];
  const passed = allGates.filter((g) => g.status === "PASS").length;
  const certified = allGates.length === 8 && passed === 8;
  const certificationBundleSha256 = hashOf({ deterministicPayloadSha256, gates: allGates, certified });

  return deepFreeze({
    contractVersion: EXECUTION_PROTOCOL_VERSION,
    certified,
    passedGateCount: passed,
    totalGateCount: 8 as const,
    gates: allGates,
    stageOrder: [...EXECUTION_STAGES],
    roundComparison,
    substrateGuardProofs: suite.guardProofs,
    policyRejectionProofs: suite.injectionOutcomes.map((o) => ({ ...o, ok: !o.accepted && o.policyUnchanged })),
    persistenceProof: {
      serializedPolicySha256: suite.serializedPolicySha256,
      coldRestartPolicySha256: suite.coldRestartPolicySha256,
      coldRestartMatches: suite.serializedPolicySha256 === suite.coldRestartPolicySha256,
      tamperedPolicyRejected: suite.tamperedPolicyRejected,
      tamperReason: suite.tamperReason,
      round2SelectionsIdenticalAfterColdRestart: selectionsIdentical,
    },
    sealedStackChecks: sealed,
    hardwareBoundary: HARDWARE_BOUNDARY,
    deterministicPayloadSha256,
    certificationBundleSha256,
    telemetry: { totalWallClockMs: Date.now() - t0, note: "wall-clock telemetry excluded from certificationBundleSha256" },
  });
}
