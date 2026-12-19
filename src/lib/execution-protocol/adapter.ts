/**
 * aethel.execution/1 — unified execution adapter (Plane B: EXECUTE -> VERIFY -> MEASURE).
 *
 * One interface executes both provider classes:
 *   CPU_LIVE                          real deterministic CPU kernels for the 5 customer BYOB families.
 *   VIRTUAL_RESEARCH_SIMULATION_ONLY  PR #171 V1.5 VirtualScp4dChip (scp4d_fsd / scp4d_ede, d=0) and
 *                                     PR #170 recursive Sierpinski tetrix fabric (vertex_bridged /
 *                                     cavity_hubbed, d = 0..3), verified against evaluateScp4dOracle.
 *
 * Strict substrate guard: a CPU_LIVE customer workload is never routed to a virtual research provider,
 * and virtual research output can never be claimed as live customer execution.
 */
import { performance } from "node:perf_hooks";
import { evaluateScp4dOracle } from "../scp4d-hw-proof/oracle";
import {
  TETRIX_DEPTHS,
  computeDepth0Reference,
  executeTetrixFabric,
  toTetrixOracleProgram,
  type TetrixArchitecture,
  type TetrixDepth,
} from "../sierpinski-tetrix";
import { VirtualScp4dChip, digestCanonicalEmissions } from "../v15-virtual-sufficiency";
import {
  SUBSTRATE_DESCRIPTORS,
  deepFreeze,
  hashOf,
  isCpuFamilyId,
  round3,
  round6,
  sha256Typed,
  type ExecutionObjective,
  type ProviderClass,
  type VirtualFamilyId,
} from "./contract";
import { tetrixWorkloadForRegime, type WorkloadProfile } from "./characterizer";
import {
  CPU_STRATEGIES,
  cpuStrategy,
  exactInt32Equal,
  generateCpuInput,
  cpuDistributionOf,
  independentCpuOracle,
} from "./cpu-kernels";

export interface StrategyCandidate {
  readonly strategyId: string;
  readonly providerClass: ProviderClass;
  readonly description: string;
}

export interface AdapterExecution {
  readonly strategyId: string;
  readonly providerClass: ProviderClass;
  readonly executedProviderClass: ProviderClass;
  readonly outputSha256: string;
  readonly oracleSha256: string;
  readonly verified: boolean;
  readonly verifiedUsefulOutcomes: number;
  readonly totalComputeCost: number;
  readonly computeCostUnit: "deterministic_operation_cost" | "deterministic_cycle_cost";
  readonly latencyMetric: number;
  readonly latencyUnit: "deterministic_operation_cost" | "critical_path_cycles";
  readonly communicationOverhead: number;
  readonly verifiedUsefulOutcomesPerTotalComputeCost: number;
  readonly wallClockMs: number;
  readonly oracleDigest: string;
  readonly detail: Readonly<Record<string, string | number | boolean | null>>;
}

export class SubstrateBoundaryError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = "SubstrateBoundaryError";
  }
}

export interface SubstrateGuardDecision {
  readonly allowed: boolean;
  readonly code: string;
  readonly declaredProviderClass: ProviderClass;
  readonly requestedProviderClass: ProviderClass;
  readonly claimedAsLiveCustomerExecution: boolean;
  readonly reason: string;
}

/** Pure guard decision (never throws) so negative tests can assert rejection explicitly. */
export function evaluateSubstrateGuard(
  declaredProviderClass: ProviderClass,
  requestedProviderClass: ProviderClass,
  claimedAsLiveCustomerExecution: boolean
): SubstrateGuardDecision {
  let code = "ALLOWED";
  let reason = "declared provider class matches requested provider class";
  if (declaredProviderClass !== requestedProviderClass) {
    code = "REJECTED_CROSS_SUBSTRATE_ROUTING";
    reason = "workload declared " + declaredProviderClass + " cannot be routed to " + requestedProviderClass;
  } else if (requestedProviderClass === "VIRTUAL_RESEARCH_SIMULATION_ONLY" && claimedAsLiveCustomerExecution) {
    code = "REJECTED_VIRTUAL_RESEARCH_CLAIMED_AS_LIVE_CUSTOMER_EXECUTION";
    reason = "virtual research provider output is evidence-only and cannot be claimed as live customer execution";
  } else if (
    requestedProviderClass === "VIRTUAL_RESEARCH_SIMULATION_ONLY" &&
    SUBSTRATE_DESCRIPTORS.VIRTUAL_RESEARCH_SIMULATION_ONLY.liveCustomerEligible
  ) {
    code = "REJECTED_VIRTUAL_DESCRIPTOR_MISCONFIGURED";
    reason = "virtual research descriptor must not be live-customer eligible";
  }
  return deepFreeze({
    allowed: code === "ALLOWED",
    code,
    declaredProviderClass,
    requestedProviderClass,
    claimedAsLiveCustomerExecution,
    reason,
  });
}

export function assertSubstrateAllowed(decision: SubstrateGuardDecision): void {
  if (!decision.allowed) throw new SubstrateBoundaryError(decision.code, decision.reason);
}

// ---------------- strategy catalogues ----------------
export function virtualStrategyId(family: VirtualFamilyId, depth: TetrixDepth): string {
  return family + "@d" + String(depth);
}

export function listStrategies(profile: WorkloadProfile): readonly StrategyCandidate[] {
  if (isCpuFamilyId(profile.familyId)) {
    return CPU_STRATEGIES[profile.familyId].map((s) => ({
      strategyId: s.strategyId,
      providerClass: "CPU_LIVE" as const,
      description: s.description,
    }));
  }
  const family = profile.familyId as VirtualFamilyId;
  if (family === "scp4d_fsd" || family === "scp4d_ede") {
    return [{ strategyId: virtualStrategyId(family, 0), providerClass: "VIRTUAL_RESEARCH_SIMULATION_ONLY", description: "V1.5 VirtualScp4dChip single virtual chip (d=0)" }];
  }
  return TETRIX_DEPTHS.map((d) => ({
    strategyId: virtualStrategyId(family, d),
    providerClass: "VIRTUAL_RESEARCH_SIMULATION_ONLY" as const,
    description: "Sierpinski tetrix " + family.replace("tetrix_", "") + " depth d=" + String(d) + " (" + String(4 ** d) + " virtual chips)",
  }));
}

/** Cold-start baseline strategy used by Round 1 before verified experience exists. */
export function coldBaselineStrategy(profile: WorkloadProfile): string {
  const all = listStrategies(profile);
  if (isCpuFamilyId(profile.familyId)) return "baseline_scalar";
  // Virtual cold baseline: the deepest declared recursion (exploration start), so RECURSE can move toward the optimum.
  return all[all.length - 1].strategyId;
}

function ratio(outcomes: number, cost: number): number {
  return cost <= 0 ? 0 : round6(outcomes / cost);
}

// ---------------- CPU execution ----------------
function executeCpu(profile: WorkloadProfile, strategyId: string): AdapterExecution {
  if (!isCpuFamilyId(profile.familyId)) throw new Error("not a CPU family");
  const spec = cpuStrategy(profile.familyId, strategyId);
  if (!spec) throw new Error("unknown CPU strategy " + strategyId + " for " + profile.familyId);
  const input = generateCpuInput(profile.familyId, profile.problemSize, profile.determinismSeed, cpuDistributionOf(profile.workloadId));
  const result = spec.run(input);
  const oracle = independentCpuOracle(profile.familyId, input);
  const outputSha256 = sha256Typed(result.output);
  const oracleSha256 = sha256Typed(oracle);
  const verified = exactInt32Equal(result.output, oracle) && outputSha256 === oracleSha256;
  const outcomes = verified ? result.output.length : 0;
  return deepFreeze({
    strategyId,
    providerClass: "CPU_LIVE" as const,
    executedProviderClass: "CPU_LIVE" as const,
    outputSha256,
    oracleSha256,
    oracleDigest: oracleSha256,
    verified,
    verifiedUsefulOutcomes: outcomes,
    totalComputeCost: result.operationCost,
    computeCostUnit: "deterministic_operation_cost" as const,
    latencyMetric: result.operationCost,
    latencyUnit: "deterministic_operation_cost" as const,
    communicationOverhead: 0,
    verifiedUsefulOutcomesPerTotalComputeCost: ratio(outcomes, result.operationCost),
    wallClockMs: round3(result.wallClockMs),
    detail: {
      familyId: profile.familyId,
      outputLength: result.output.length,
      arithOps: result.costBreakdown.arith,
      sequentialAccesses: result.costBreakdown.seq,
      stridedAccesses: result.costBreakdown.strided,
      calls: result.costBreakdown.calls,
    },
  });
}

// ---------------- virtual research execution ----------------
function executeVirtual(profile: WorkloadProfile, strategyId: string): AdapterExecution {
  if (!profile.regime) throw new Error("virtual profile missing regime");
  const family = profile.familyId as VirtualFamilyId;
  const workload = tetrixWorkloadForRegime(profile.regime);
  const m = /^(.+)@d([0-3])$/.exec(strategyId);
  if (!m || m[1] !== family) throw new Error("unknown virtual strategy " + strategyId + " for " + family);
  const depth = Number(m[2]) as TetrixDepth;
  const t0 = performance.now();

  if (family === "scp4d_fsd" || family === "scp4d_ede") {
    if (depth !== 0) throw new Error("single virtual chip strategies are d=0 only");
    const engine = family === "scp4d_fsd" ? "FSD" : "EDE";
    const program = toTetrixOracleProgram(workload);
    const oracle = evaluateScp4dOracle(engine, program);
    const chip = VirtualScp4dChip.fromProgram(engine, program);
    const snap = chip.runBeats(program.beats);
    const outputSha256 = digestCanonicalEmissions(snap.emissions);
    const oracleSha256 = digestCanonicalEmissions(oracle.emissions);
    const verified = oracle.ok && !oracle.err && !snap.err && outputSha256 === oracleSha256;
    const outcomes = verified ? snap.emissions.length : 0;
    const cost = snap.totalCycles;
    return deepFreeze({
      strategyId,
      providerClass: "VIRTUAL_RESEARCH_SIMULATION_ONLY" as const,
      executedProviderClass: "VIRTUAL_RESEARCH_SIMULATION_ONLY" as const,
      outputSha256,
      oracleSha256,
      oracleDigest: oracle.digest,
      verified,
      verifiedUsefulOutcomes: outcomes,
      totalComputeCost: cost,
      computeCostUnit: "deterministic_cycle_cost" as const,
      latencyMetric: cost,
      latencyUnit: "critical_path_cycles" as const,
      communicationOverhead: 0,
      verifiedUsefulOutcomesPerTotalComputeCost: ratio(outcomes, cost),
      wallClockMs: round3(performance.now() - t0),
      detail: { engine, depth: 0, chipCount: 1, provider: "v15_virtual_scp4d_chip", oracleDigest: oracle.digest, stateSha256: snap.stateSha256 },
    });
  }

  const architecture: TetrixArchitecture = family === "tetrix_vertex_bridged" ? "vertex_bridged" : "cavity_hubbed";
  // Engine is part of the strategy search: run both engines at this depth/architecture and keep the one
  // best for the declared objective among verified candidates (deterministic tie-break FSD before EDE).
  const engines = ["FSD", "EDE"] as const;
  const runs = engines.map((engine) => {
    const ref = computeDepth0Reference(workload, engine);
    const r = executeTetrixFabric({ workload, engine, architecture, depth, depth0Reference: ref });
    const oracle = evaluateScp4dOracle(engine, toTetrixOracleProgram(workload));
    const verified = r.ok && r.verification.verified && r.verification.exactMatchSemanticOracle && r.verification.semanticOracleDigest === oracle.digest;
    return { engine, r, oracleDigest: oracle.digest, verified };
  });
  const verifiedRuns = runs.filter((x) => x.verified);
  const pool = verifiedRuns.length > 0 ? verifiedRuns : runs;
  const objective: ExecutionObjective = profile.objective;
  const sorted = [...pool].sort((a, b) => {
    if (objective === "min_critical_path_latency") {
      if (a.r.performance.criticalPathCycles !== b.r.performance.criticalPathCycles) return a.r.performance.criticalPathCycles - b.r.performance.criticalPathCycles;
    }
    if (a.r.performance.totalComputeCostCycles !== b.r.performance.totalComputeCostCycles) return a.r.performance.totalComputeCostCycles - b.r.performance.totalComputeCostCycles;
    if (a.r.performance.criticalPathCycles !== b.r.performance.criticalPathCycles) return a.r.performance.criticalPathCycles - b.r.performance.criticalPathCycles;
    return a.engine.localeCompare(b.engine);
  });
  const best = sorted[0];
  const r = best.r;
  const outcomes = best.verified ? r.aggregatedOutput.decisions.length : 0;
  const cost = r.performance.totalComputeCostCycles;
  return deepFreeze({
    strategyId,
    providerClass: "VIRTUAL_RESEARCH_SIMULATION_ONLY" as const,
    executedProviderClass: "VIRTUAL_RESEARCH_SIMULATION_ONLY" as const,
    outputSha256: r.aggregatedOutput.aggregatedDecisionsSha256,
    oracleSha256: hashOf({ semanticOracleDigest: best.oracleDigest, depth0ReferenceSha256: r.verification.depth0ReferenceSha256 }),
    oracleDigest: best.oracleDigest,
    verified: best.verified,
    verifiedUsefulOutcomes: outcomes,
    totalComputeCost: cost,
    computeCostUnit: "deterministic_cycle_cost" as const,
    latencyMetric: r.performance.criticalPathCycles,
    latencyUnit: "critical_path_cycles" as const,
    communicationOverhead: r.interconnect.totalInterconnectCostCycles,
    verifiedUsefulOutcomesPerTotalComputeCost: ratio(outcomes, cost),
    wallClockMs: round3(performance.now() - t0),
    detail: {
      engine: best.engine,
      architecture,
      depth,
      chipCount: r.chipCount,
      hubCount: r.hubCount,
      provider: "pr170_sierpinski_tetrix_fabric",
      semanticOracleDigest: r.verification.semanticOracleDigest,
      oracleDigest: best.oracleDigest,
      exactMatchDepth0Reference: r.verification.exactMatchDepth0Reference,
      criticalPathCycles: r.performance.criticalPathCycles,
      communicationOverheadRatio: r.interconnect.communicationOverheadRatio,
      executionSha256: r.executionSha256,
      // Oracle hash agreement is recorded via semanticOracleDigest equality; output hash is the aggregated decision hash.
      oracleAgreement: r.verification.semanticOracleDigest === best.oracleDigest,
    },
  });
}

export function executeStrategy(
  profile: WorkloadProfile,
  strategyId: string,
  requestedProviderClass: ProviderClass,
  claimedAsLiveCustomerExecution: boolean
): AdapterExecution {
  const decision = evaluateSubstrateGuard(profile.providerClass, requestedProviderClass, claimedAsLiveCustomerExecution);
  assertSubstrateAllowed(decision);
  if (profile.providerClass === "CPU_LIVE") return executeCpu(profile, strategyId);
  return executeVirtual(profile, strategyId);
}
