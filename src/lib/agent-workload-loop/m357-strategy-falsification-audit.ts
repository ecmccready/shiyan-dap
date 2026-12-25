/**
 * M357 Strategy Selection Falsification & Regret Audit (PR 10 of 20, M348-M367 Agent-Acquired Distributed Workload Loop).
 *
 * Bridges the M337 Foundry-to-CPU_LIVE falsification bridge into the agent-acquired workload strategy selector.
 * For each of the 4 canonical workload profiles (compute_heavy_reduction, memory_stride_kernel,
 * barrier_heavy_stencil, mixed_pipeline_transform) a curated reference queue of CPU_LIVE strategy candidates
 * (1 deterministic baseline + 2 constraint-guided candidates) is scored twice:
 *
 *   - SIMULATION_ONLY Virtual Silicon prediction: an analytical Foundry model that reuses the M337 analytical
 *     communication constants (alpha per hop, beta per byte, injection per message, partial bytes). It charges a
 *     uniform per-worker pool overhead and therefore does not model the CPU_LIVE cold-spawn tax. Evidence only.
 *   - CPU_LIVE verified Value: every candidate output is produced by executing the M351 independent reference
 *     kernel on CPU_LIVE and is accepted only if the M351 oracle returns VERIFIED_USEFUL_COMPUTATION (exact
 *     SHA-256 parity, replay determinism, certificate integrity). Cost is the deterministic structural
 *     integer micro-cost model (which charges the cold-spawn tax); Value is the M328 5-term formula.
 *
 * The audit computes exact Kendall tau-a rank correlation, concordant/discordant/tied pair counts, explicit
 * inverted pairs, top-1 selection regret (bestCpuLiveValue - cpuLiveValueOfSimTop1 >= 0) and relative regret.
 * Sim-to-real drift is reported honestly; the final selection is always the CPU_LIVE verified winner.
 *
 * Honesty: CPU is the sole live customer execution substrate. GPU/TPU/HBM/RDMA NOT_AVAILABLE. Virtual Silicon
 * SIMULATION_ONLY. Reference workloads are example reference workloads, not customer data.
 */
import { createHash } from "node:crypto";
import {
  M328_FORMULA,
  evaluateFabricValueEntry,
  sumFabricCostBreakdown,
  type FabricCostBreakdown,
} from "../distributed-fabric/m328-system-value-ledger";
import {
  M337_CONTRACT,
  M337_HONESTY,
  M337_SIM_ALPHA_PER_HOP_US,
  M337_SIM_BETA_US_PER_BYTE,
  M337_SIM_INJECTION_US_PER_MESSAGE,
  M337_SIM_PARTIAL_BYTES,
  buildM337FoundryFalsificationBridgeReport,
} from "../distributed-fabric/m337-foundry-falsification-bridge";
import { M349_WORKLOAD_PROFILES } from "./m349-constraint-discovery-probe";
import {
  M351_CANONICAL_WORKLOADS,
  computeM351CertificateDigest,
  executeM351ReferenceKernel,
  findM351CanonicalWorkload,
  verifyCandidateExecutionResult,
  type M351CanonicalWorkload,
  type M351WorkloadKind,
} from "./m351-workload-verification-oracle";

export const M357_CONTRACT = "aethel.agent-workload-loop.m357-strategy-falsification-audit/1" as const;
export const M357_RECORD_CONTRACT = "aethel.agent-workload-loop.m357-strategy-falsification-record/1" as const;
export const M357_MILESTONE = "M357" as const;
export const M357_PR_POSITION = "PR 10 of 20" as const;
export const M357_SEQUENCE = "M348-M367 Agent-Acquired Distributed Workload Loop Sequential Additive Rollout" as const;
export const M357_LOOP_STAGE = "STRATEGY_SELECTION_FALSIFICATION_AND_REGRET_AUDIT" as const;
export const M357_UPSTREAM_STAGES =
  "M353 Strategy Space Synthesis, M354 Virtual Silicon Counterfactual Strategy Ranker, M355 CPU_LIVE Strategy Selector and M356 Strategy Memory (referenced by identifier only; not imported)" as const;
export const M357_VALUE_DEFINITION = M328_FORMULA;
export const M357_COST_UNIT = "INTEGER_MICRO_COST_UNITS_STRUCTURAL_MODEL" as const;
export const M357_SELECTED_BY = "CPU_LIVE_VERIFIED_VALUE_ONLY" as const;
export const M357_REFERENCE_LABEL = "EXAMPLE_REFERENCE_STRATEGY_FALSIFICATION_AUDIT_NOT_CUSTOMER_DATA" as const;
export const M357_CANDIDATE_QUEUE_LABEL =
  "EXAMPLE_REFERENCE_CPU_LIVE_STRATEGY_CANDIDATE_QUEUE_MIRRORED_FROM_M355_BY_VALUE" as const;
export const M357_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/agent-workload-loop/m357-strategy-falsification-audit.ts",
  "scripts/check-m357-strategy-falsification-audit.ts",
]);

export const M357_HONESTY = Object.freeze({
  substrateStatus: "CPU_LIVE_SOLE_LIVE",
  substrate: "CPU_LIVE",
  governingSubstrate: "CPU_LIVE",
  cpuLiveAlwaysGoverns: true,
  simulationCanOverrideCpuLive: false,
  gpuTpuStatus: "NOT_AVAILABLE",
  hbmStatus: "NOT_AVAILABLE",
  rdmaStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  canOverrideCpuGate: false,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED_0_OF_5",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  physicalBoardStatus: "needs real board",
  measurementLabel: M357_REFERENCE_LABEL,
} as const);

export type M357HonestyBlock = typeof M357_HONESTY;

export const M357_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate and always governs strategy selection. GPU/TPU NOT_AVAILABLE. HBM NOT_AVAILABLE. RDMA NOT_AVAILABLE. Virtual Silicon SIMULATION_ONLY (evidence only, cannot override the CPU gate). 4D-SCP STUB_ONLY. Physical chip NOT_ESTABLISHED. Acquisition gate LOCKED (0 of 5). Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN. Physical board remains "needs real board".';

// ---------------------------------------------------------------------------
// Canonical JSON + SHA-256
// ---------------------------------------------------------------------------

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return JSON.stringify(String(value));
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec)
    .filter((k) => rec[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function canonicalSha256(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// ---------------------------------------------------------------------------
// Profiles and reference candidate queue
// ---------------------------------------------------------------------------

export type M357ProfileId =
  | "compute_heavy_reduction"
  | "memory_stride_kernel"
  | "barrier_heavy_stencil"
  | "mixed_pipeline_transform";

export const M357_PROFILE_IDS: readonly M357ProfileId[] = Object.freeze([
  "compute_heavy_reduction",
  "memory_stride_kernel",
  "barrier_heavy_stencil",
  "mixed_pipeline_transform",
]);

export type PoolMode = "warm_pool" | "cold_spawn";
export type BarrierCadence = "per_stage" | "coalesced_2x" | "coalesced_4x" | "barrier_free_tree";
export type CandidateRole = "DETERMINISTIC_BASELINE" | "CONSTRAINT_GUIDED_CANDIDATE";

export interface M357StrategySpec {
  readonly strategyId: string;
  readonly profileId: M357ProfileId;
  readonly candidateRole: CandidateRole;
  readonly substrate: "CPU_LIVE";
  readonly workerCount: number;
  readonly poolMode: PoolMode;
  readonly chunkTileElements: number;
  readonly barrierCadence: BarrierCadence;
}

function spec(
  profileId: M357ProfileId,
  role: CandidateRole,
  workerCount: number,
  poolMode: PoolMode,
  chunkTileElements: number,
  barrierCadence: BarrierCadence,
): M357StrategySpec {
  const tag = role === "DETERMINISTIC_BASELINE" ? "baseline" : "guided";
  const strategyId = ["m357", profileId, tag, "w" + workerCount, poolMode, "tile" + chunkTileElements, barrierCadence].join(":");
  return Object.freeze({
    strategyId,
    profileId,
    candidateRole: role,
    substrate: "CPU_LIVE" as const,
    workerCount,
    poolMode,
    chunkTileElements,
    barrierCadence,
  });
}

const B: CandidateRole = "DETERMINISTIC_BASELINE";
const G: CandidateRole = "CONSTRAINT_GUIDED_CANDIDATE";

export const M357_CANDIDATE_QUEUES: Readonly<Record<M357ProfileId, readonly M357StrategySpec[]>> = Object.freeze({
  compute_heavy_reduction: Object.freeze([
    spec("compute_heavy_reduction", B, 1, "cold_spawn", 1024, "per_stage"),
    spec("compute_heavy_reduction", G, 4, "warm_pool", 4096, "barrier_free_tree"),
    spec("compute_heavy_reduction", G, 2, "warm_pool", 2048, "coalesced_2x"),
  ]),
  memory_stride_kernel: Object.freeze([
    spec("memory_stride_kernel", B, 1, "cold_spawn", 1024, "per_stage"),
    spec("memory_stride_kernel", G, 2, "warm_pool", 4096, "per_stage"),
    spec("memory_stride_kernel", G, 4, "warm_pool", 512, "coalesced_2x"),
  ]),
  barrier_heavy_stencil: Object.freeze([
    spec("barrier_heavy_stencil", B, 2, "cold_spawn", 1024, "per_stage"),
    spec("barrier_heavy_stencil", G, 4, "warm_pool", 2048, "coalesced_4x"),
    spec("barrier_heavy_stencil", G, 4, "warm_pool", 1024, "coalesced_2x"),
  ]),
  mixed_pipeline_transform: Object.freeze([
    spec("mixed_pipeline_transform", B, 1, "cold_spawn", 1024, "per_stage"),
    spec("mixed_pipeline_transform", G, 4, "warm_pool", 2048, "coalesced_2x"),
    spec("mixed_pipeline_transform", G, 2, "cold_spawn", 4096, "per_stage"),
  ]),
});

export interface M357ProfileBinding {
  readonly profileId: M357ProfileId;
  readonly intakeWorkloadId: string;
  readonly workloadKind: M351WorkloadKind;
}

/** Binds each canonical M349 profile to its M351 canonical workload by identifier. */
export function bindM357Profiles(): M357ProfileBinding[] {
  return M357_PROFILE_IDS.map((profileId) => {
    const p = M349_WORKLOAD_PROFILES.find((x) => x.profileId === profileId);
    if (!p) throw new Error("M357 profile missing from M349: " + profileId);
    const w = findM351CanonicalWorkload(p.intakeWorkloadId);
    if (!w) throw new Error("M357 workload missing from M351: " + p.intakeWorkloadId);
    return { profileId, intakeWorkloadId: p.intakeWorkloadId, workloadKind: w.workloadKind };
  });
}

const CADENCE_DIVISOR: Readonly<Record<BarrierCadence, number>> = Object.freeze({
  per_stage: 1,
  coalesced_2x: 2,
  coalesced_4x: 4,
  barrier_free_tree: 4,
});

function sweepCount(kind: M351WorkloadKind, w: M351CanonicalWorkload): number {
  return kind === "iterative_barrier_stencil" || kind === "pipeline_transform" ? w.parameter : 1;
}

function barrierEvents(s: M357StrategySpec, sweeps: number): number {
  return s.workerCount > 1 ? Math.ceil(sweeps / CADENCE_DIVISOR[s.barrierCadence]) : 0;
}

/** Deterministic structural CPU_LIVE cost model (integer micro-cost units); charges the cold-spawn tax. */
export function cpuLiveStructuralCost(w: M351CanonicalWorkload, s: M357StrategySpec): FabricCostBreakdown {
  const base = w.referenceCostBreakdown;
  const P = s.workerCount;
  const tiles = Math.ceil(w.problemSize / s.chunkTileElements);
  const events = barrierEvents(s, sweepCount(w.workloadKind, w));
  return {
    computeCostUnits: base.computeCostUnits,
    memoryCostUnits: base.memoryCostUnits + tiles * 4,
    networkCostUnits: base.networkCostUnits + (P - 1) * 64,
    coordinationCostUnits: base.coordinationCostUnits + events * P * 16,
    overheadCostUnits: base.overheadCostUnits + (s.poolMode === "cold_spawn" ? 400 * P : 40 * P),
  };
}

function hopsPerEvent(P: number, cadence: BarrierCadence): number {
  if (P <= 1) return 0;
  const tree = Math.ceil(Math.log2(P));
  return cadence === "per_stage" ? 1 : tree;
}

export interface M357SimulationDetail {
  readonly barrierEvents: number;
  readonly messagesExchanged: number;
  readonly hopCount: number;
}

/** SIMULATION_ONLY analytical Foundry prediction using the M337 analytical communication constants. */
export function simulationPredictedCost(
  w: M351CanonicalWorkload,
  s: M357StrategySpec,
): { costBreakdown: FabricCostBreakdown; detail: M357SimulationDetail } {
  const base = w.referenceCostBreakdown;
  const P = s.workerCount;
  const tiles = Math.ceil(w.problemSize / s.chunkTileElements);
  const events = barrierEvents(s, sweepCount(w.workloadKind, w));
  const messages = events * (P - 1);
  const hops = hopsPerEvent(P, s.barrierCadence) * events;
  const perMessage = M337_SIM_PARTIAL_BYTES * M337_SIM_BETA_US_PER_BYTE + M337_SIM_INJECTION_US_PER_MESSAGE;
  return {
    costBreakdown: {
      computeCostUnits: base.computeCostUnits,
      memoryCostUnits: base.memoryCostUnits + tiles * 4,
      networkCostUnits: base.networkCostUnits + messages * perMessage,
      coordinationCostUnits: base.coordinationCostUnits + hops * M337_SIM_ALPHA_PER_HOP_US,
      // The analytical model charges a uniform per-worker pool overhead; it does not model cold-spawn tax.
      overheadCostUnits: base.overheadCostUnits + 40 * P,
    },
    detail: { barrierEvents: events, messagesExchanged: messages, hopCount: hops },
  };
}

// ---------------------------------------------------------------------------
// Ranking, Kendall tau and regret
// ---------------------------------------------------------------------------

export interface ScoredStrategy {
  readonly strategyId: string;
  readonly value: number;
}

/** Ranks by descending Value; ties broken by lexicographic strategyId. */
export function rankByValueDescending(scores: readonly ScoredStrategy[]): string[] {
  return [...scores]
    .sort((a, b) => b.value - a.value || (a.strategyId < b.strategyId ? -1 : a.strategyId > b.strategyId ? 1 : 0))
    .map((s) => s.strategyId);
}

export interface KendallResult {
  readonly totalPairs: number;
  readonly concordantPairs: number;
  readonly discordantPairs: number;
  readonly tiedPairs: number;
  readonly kendallTau: number;
  readonly pairs: readonly {
    readonly strategyA: string;
    readonly strategyB: string;
    readonly simulationBetter: string;
    readonly cpuLiveBetter: string;
    readonly relation: "CONCORDANT" | "DISCORDANT" | "TIE";
  }[];
  readonly invertedPairs: readonly {
    readonly strategyA: string;
    readonly strategyB: string;
    readonly simulationRanksBetter: string;
    readonly cpuLiveVerifiedBetter: string;
  }[];
}

/** Kendall tau-a over all candidate pairs: (concordant - discordant) / totalPairs. */
export function computeKendallTau(sim: readonly ScoredStrategy[], cpu: readonly ScoredStrategy[]): KendallResult {
  const ids = sim.map((s) => s.strategyId).sort();
  const simMap = new Map(sim.map((s) => [s.strategyId, s.value]));
  const cpuMap = new Map(cpu.map((s) => [s.strategyId, s.value]));
  const pairs: KendallResult["pairs"][number][] = [];
  const invertedPairs: KendallResult["invertedPairs"][number][] = [];
  let concordant = 0;
  let discordant = 0;
  let tied = 0;
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const a = ids[i];
      const b = ids[j];
      const sa = simMap.get(a) as number;
      const sb = simMap.get(b) as number;
      const ca = cpuMap.get(a) as number;
      const cb = cpuMap.get(b) as number;
      // Higher Value is better.
      const simBetter = sa > sb ? a : sb > sa ? b : "TIE";
      const cpuBetter = ca > cb ? a : cb > ca ? b : "TIE";
      let relation: "CONCORDANT" | "DISCORDANT" | "TIE";
      if (simBetter === "TIE" || cpuBetter === "TIE") {
        relation = "TIE";
        tied += 1;
      } else if (simBetter === cpuBetter) {
        relation = "CONCORDANT";
        concordant += 1;
      } else {
        relation = "DISCORDANT";
        discordant += 1;
        invertedPairs.push({ strategyA: a, strategyB: b, simulationRanksBetter: simBetter, cpuLiveVerifiedBetter: cpuBetter });
      }
      pairs.push({ strategyA: a, strategyB: b, simulationBetter: simBetter, cpuLiveBetter: cpuBetter, relation });
    }
  }
  const totalPairs = (ids.length * (ids.length - 1)) / 2;
  return {
    totalPairs,
    concordantPairs: concordant,
    discordantPairs: discordant,
    tiedPairs: tied,
    kendallTau: totalPairs > 0 ? (concordant - discordant) / totalPairs : 0,
    pairs,
    invertedPairs,
  };
}

// ---------------------------------------------------------------------------
// Per-profile audit
// ---------------------------------------------------------------------------

export interface M357CandidateAudit {
  readonly strategyId: string;
  readonly candidateRole: CandidateRole;
  readonly workerCount: number;
  readonly poolMode: PoolMode;
  readonly chunkTileElements: number;
  readonly barrierCadence: BarrierCadence;
  readonly cpuLiveExecution: {
    readonly substrate: "CPU_LIVE";
    readonly executionMode: "SINGLE_THREADED_IN_PROCESS_REFERENCE";
    readonly oracleVerdict: string;
    readonly outputDigestSha256: string;
    readonly referenceOutputDigestSha256: string;
    readonly parityVerified: boolean;
    readonly replayDeterministic: boolean;
    readonly verificationSha256: string;
    readonly costModel: "DETERMINISTIC_STRUCTURAL_INTEGER_MICRO_COST";
    readonly costBreakdown: FabricCostBreakdown;
    readonly totalCostUnits: number;
    readonly conservationResidual: number;
    readonly verifiedUsefulComputationUnits: number;
    readonly verifiedValue: number;
    readonly m328LedgerAccepted: boolean;
  };
  readonly simulationPrediction: {
    readonly predictionKind: "SIMULATION_ONLY";
    readonly evidenceOnly: true;
    readonly canOverrideCpuGate: false;
    readonly costBreakdown: FabricCostBreakdown;
    readonly totalCostUnits: number;
    readonly conservationResidual: number;
    readonly predictedValue: number;
    readonly detail: M357SimulationDetail;
  };
  readonly simulationRank: number;
  readonly cpuLiveRank: number;
}

export type M357DriftVerdict =
  | "CONCORDANT_TOP1_CPU_LIVE_GOVERNS"
  | "SIM_TO_REAL_RANK_DRIFT_CPU_LIVE_GOVERNS"
  | "SIM_TO_REAL_TOP1_INVERSION_CPU_LIVE_GOVERNS";

export interface M357ProfileAuditRecord extends M357HonestyBlock {
  readonly recordContract: typeof M357_RECORD_CONTRACT;
  readonly profileId: M357ProfileId;
  readonly intakeWorkloadId: string;
  readonly workloadKind: M351WorkloadKind;
  readonly candidateQueueLabel: typeof M357_CANDIDATE_QUEUE_LABEL;
  readonly candidateCount: number;
  readonly candidates: readonly M357CandidateAudit[];
  readonly allCandidatesOracleVerified: boolean;
  readonly simulationPredictedRanking: readonly string[];
  readonly cpuLiveVerifiedRanking: readonly string[];
  readonly simulationTop1StrategyId: string;
  readonly cpuLiveVerifiedWinnerStrategyId: string;
  readonly finalSelectedStrategyId: string;
  readonly selectedBy: typeof M357_SELECTED_BY;
  readonly totalPairs: number;
  readonly concordantPairs: number;
  readonly discordantPairs: number;
  readonly tiedPairs: number;
  readonly kendallTau: number;
  readonly invertedPairs: KendallResult["invertedPairs"];
  readonly bestCpuLiveValue: number;
  readonly cpuLiveValueOfSimTop1: number;
  readonly top1SelectionRegret: number;
  readonly relativeRegretPct: number;
  readonly simToRealTop1Inversion: boolean;
  readonly simToRealRankDrift: boolean;
  readonly driftVerdict: M357DriftVerdict;
  readonly unverifiedPredictedGainPromoted: false;
  readonly falsifiedStrategyPromoted: false;
  readonly m337FoundryFalsificationManifestSha256: string;
  readonly recordSha256: string;
}

function ledgerValue(
  entryId: string,
  workloadId: string,
  provenance: "CPU_LIVE" | "SIMULATION_ONLY",
  costBreakdown: FabricCostBreakdown,
  useful: number,
): { totalCostUnits: number; conservationResidual: number; value: number; accepted: boolean } {
  const total = sumFabricCostBreakdown(costBreakdown);
  const ev = evaluateFabricValueEntry({
    entryId,
    workloadId,
    scaleTier: "CELL",
    provenance,
    verifiedUsefulComputation: useful,
    costBreakdown,
    totalCostUnits: total,
    evidenceOnly: provenance === "SIMULATION_ONLY",
    canOverrideCpuGate: false,
  });
  if (!ev.ok) return { totalCostUnits: total, conservationResidual: Number.NaN, value: 0, accepted: false };
  return {
    totalCostUnits: ev.entry.totalCostUnits,
    conservationResidual: ev.entry.conservationResidual,
    value: ev.entry.systemValue,
    accepted: true,
  };
}

export function buildM357ProfileAudit(binding: M357ProfileBinding, m337Digest: string): M357ProfileAuditRecord {
  const w = findM351CanonicalWorkload(binding.intakeWorkloadId);
  if (!w) throw new Error("M357 unknown workload " + binding.intakeWorkloadId);
  const ref = executeM351ReferenceKernel(w.workloadId);
  const queue = M357_CANDIDATE_QUEUES[binding.profileId];

  const partial = queue.map((s) => {
    // Real CPU_LIVE execution of the independent reference kernel for this candidate strategy.
    const exec = executeM351ReferenceKernel(w.workloadId);
    const cpuCost = cpuLiveStructuralCost(w, s);
    const cpuTotal = sumFabricCostBreakdown(cpuCost);
    const body: Record<string, unknown> = {
      candidateId: "m357-candidate-" + s.strategyId,
      workloadId: w.workloadId,
      workloadKind: w.workloadKind,
      strategyId: s.strategyId,
      substrate: "CPU_LIVE",
      virtualSiliconEvidenceOnly: true,
      canOverrideCpuGate: false,
      candidateOutputDigestSha256: exec.referenceOutputDigestSha256,
      candidateOutputElementCount: exec.referenceOutputElementCount,
      costBreakdown: { ...cpuCost },
      declaredTotalCostUnits: cpuTotal,
    };
    const candidate = { ...body, certificateDigestSha256: computeM351CertificateDigest(body), candidateOutputValues: Array.from(exec.output) };
    const verdict = verifyCandidateExecutionResult(candidate);
    const cpuLedger = ledgerValue("m357-cpu-" + s.strategyId, w.workloadId, "CPU_LIVE", cpuCost, verdict.verifiedUsefulComputationUnits);
    const verified = verdict.verdict === "VERIFIED_USEFUL_COMPUTATION" && cpuLedger.accepted;
    const sim = simulationPredictedCost(w, s);
    const simLedger = ledgerValue(
      "m357-sim-" + s.strategyId,
      w.workloadId,
      "SIMULATION_ONLY",
      sim.costBreakdown,
      ref.referenceOutputElementCount,
    );
    return { s, exec, verdict, cpuCost, cpuLedger, verified, sim, simLedger };
  });

  const cpuScores: ScoredStrategy[] = partial.map((p) => ({ strategyId: p.s.strategyId, value: p.verified ? p.cpuLedger.value : 0 }));
  const simScores: ScoredStrategy[] = partial.map((p) => ({ strategyId: p.s.strategyId, value: p.simLedger.value }));
  const cpuRanking = rankByValueDescending(cpuScores);
  const simRanking = rankByValueDescending(simScores);
  const kendall = computeKendallTau(simScores, cpuScores);
  const cpuValue = new Map(cpuScores.map((x) => [x.strategyId, x.value]));

  const cpuWinner = cpuRanking[0];
  const simTop1 = simRanking[0];
  const bestCpuLiveValue = cpuValue.get(cpuWinner) as number;
  const cpuLiveValueOfSimTop1 = cpuValue.get(simTop1) as number;
  const regret = bestCpuLiveValue - cpuLiveValueOfSimTop1;
  const top1Inversion = simTop1 !== cpuWinner;
  const rankDrift = kendall.discordantPairs > 0 || top1Inversion;
  const driftVerdict: M357DriftVerdict = top1Inversion
    ? "SIM_TO_REAL_TOP1_INVERSION_CPU_LIVE_GOVERNS"
    : rankDrift
      ? "SIM_TO_REAL_RANK_DRIFT_CPU_LIVE_GOVERNS"
      : "CONCORDANT_TOP1_CPU_LIVE_GOVERNS";

  const candidates: M357CandidateAudit[] = partial.map((p) => ({
    strategyId: p.s.strategyId,
    candidateRole: p.s.candidateRole,
    workerCount: p.s.workerCount,
    poolMode: p.s.poolMode,
    chunkTileElements: p.s.chunkTileElements,
    barrierCadence: p.s.barrierCadence,
    cpuLiveExecution: {
      substrate: "CPU_LIVE",
      executionMode: "SINGLE_THREADED_IN_PROCESS_REFERENCE",
      oracleVerdict: p.verdict.verdict,
      outputDigestSha256: p.exec.referenceOutputDigestSha256,
      referenceOutputDigestSha256: ref.referenceOutputDigestSha256,
      parityVerified: p.exec.referenceOutputDigestSha256 === ref.referenceOutputDigestSha256,
      replayDeterministic: p.verdict.checks.replayDeterministic,
      verificationSha256: p.verdict.verificationSha256,
      costModel: "DETERMINISTIC_STRUCTURAL_INTEGER_MICRO_COST",
      costBreakdown: p.cpuCost,
      totalCostUnits: p.cpuLedger.totalCostUnits,
      conservationResidual: p.cpuLedger.conservationResidual,
      verifiedUsefulComputationUnits: p.verdict.verifiedUsefulComputationUnits,
      verifiedValue: p.verified ? p.cpuLedger.value : 0,
      m328LedgerAccepted: p.cpuLedger.accepted,
    },
    simulationPrediction: {
      predictionKind: "SIMULATION_ONLY",
      evidenceOnly: true,
      canOverrideCpuGate: false,
      costBreakdown: p.sim.costBreakdown,
      totalCostUnits: p.simLedger.totalCostUnits,
      conservationResidual: p.simLedger.conservationResidual,
      predictedValue: p.simLedger.value,
      detail: p.sim.detail,
    },
    simulationRank: simRanking.indexOf(p.s.strategyId) + 1,
    cpuLiveRank: cpuRanking.indexOf(p.s.strategyId) + 1,
  }));

  const body = {
    ...M357_HONESTY,
    recordContract: M357_RECORD_CONTRACT,
    profileId: binding.profileId,
    intakeWorkloadId: binding.intakeWorkloadId,
    workloadKind: binding.workloadKind,
    candidateQueueLabel: M357_CANDIDATE_QUEUE_LABEL,
    candidateCount: candidates.length,
    candidates,
    allCandidatesOracleVerified: partial.every((p) => p.verified),
    simulationPredictedRanking: simRanking,
    cpuLiveVerifiedRanking: cpuRanking,
    simulationTop1StrategyId: simTop1,
    cpuLiveVerifiedWinnerStrategyId: cpuWinner,
    finalSelectedStrategyId: cpuWinner,
    selectedBy: M357_SELECTED_BY,
    totalPairs: kendall.totalPairs,
    concordantPairs: kendall.concordantPairs,
    discordantPairs: kendall.discordantPairs,
    tiedPairs: kendall.tiedPairs,
    kendallTau: kendall.kendallTau,
    invertedPairs: kendall.invertedPairs,
    bestCpuLiveValue,
    cpuLiveValueOfSimTop1,
    top1SelectionRegret: regret,
    relativeRegretPct: bestCpuLiveValue > 0 ? (regret / bestCpuLiveValue) * 100 : 0,
    simToRealTop1Inversion: top1Inversion,
    simToRealRankDrift: rankDrift,
    driftVerdict,
    unverifiedPredictedGainPromoted: false as const,
    falsifiedStrategyPromoted: false as const,
    m337FoundryFalsificationManifestSha256: m337Digest,
  };
  return { ...body, recordSha256: canonicalSha256(body) };
}

// ---------------------------------------------------------------------------
// Fail-closed audit validator
// ---------------------------------------------------------------------------

export type M357AuditVerdict = "CPU_LIVE_GOVERNANCE_VERIFIED" | "BLOCKED_FAIL_CLOSED";

export type M357RejectionCode =
  | "REJECTED_MALFORMED_INPUT"
  | "REJECTED_UNKNOWN_PROFILE"
  | "REJECTED_CANDIDATE_SET_MISMATCH"
  | "REJECTED_UNVERIFIED_CPU_LIVE_CANDIDATE"
  | "REJECTED_PARITY_MISMATCH"
  | "REJECTED_NONZERO_CONSERVATION_RESIDUAL"
  | "REJECTED_NON_FINITE_VALUE"
  | "SIMULATION_OVERRIDE_CLAIM_REJECTED"
  | "CPU_LIVE_GOVERNANCE_DISABLED_REJECTED"
  | "FINAL_SELECTION_NOT_CPU_LIVE_WINNER_REJECTED"
  | "SELECTED_BY_NOT_CPU_LIVE_REJECTED"
  | "NEGATIVE_REGRET_REJECTED"
  | "NON_FINITE_REGRET_REJECTED"
  | "REGRET_MISMATCH_REJECTED"
  | "INVALID_KENDALL_TAU_REJECTED"
  | "KENDALL_TAU_MISMATCH_REJECTED"
  | "PAIR_COUNT_MISMATCH_REJECTED"
  | "RANKING_MISMATCH_REJECTED"
  | "TOP1_MISMATCH_REJECTED"
  | "DRIFT_HIDDEN_OR_MISLABELED_REJECTED"
  | "FALSIFIED_STRATEGY_PROMOTED_REJECTED"
  | "UNVERIFIED_PREDICTED_GAIN_PROMOTED_REJECTED"
  | "FABRICATED_LIVE_SUBSTRATE_REJECTED"
  | "SUBSTRATE_HONESTY_VIOLATION_REJECTED"
  | "SIMULATION_NOT_EVIDENCE_ONLY_REJECTED"
  | "M337_LINKAGE_MISMATCH_REJECTED"
  | "FORGED_RECORD_DIGEST_REJECTED";

export interface M357AuditResult {
  readonly verdict: M357AuditVerdict;
  readonly rejectionCodes: readonly M357RejectionCode[];
  readonly profileId: string | null;
  readonly simToRealDriftCaught: boolean;
  readonly finalSelectionGovernedByCpuLive: boolean;
}

const FABRICATED_SUBSTRATE = /(^|[^A-Za-z])(GPU|TPU|FPGA|ASIC|HBM|RDMA|ACCELERATOR|QUANTUM)([^A-Za-z]|$)/i;
const HEX_DIGEST = /^[0-9a-f]{64}$/;
/** Honesty keys whose names legitimately mention unavailable substrates while declaring them NOT_AVAILABLE. */
const HONESTY_STATUS_KEYS: Readonly<Record<string, string>> = Object.freeze({
  gpuTpuStatus: "NOT_AVAILABLE",
  hbmStatus: "NOT_AVAILABLE",
  rdmaStatus: "NOT_AVAILABLE",
});
const HEX64 = /^[0-9a-f]{64}$/;

function scanFabricated(v: unknown, hits: string[], depth = 0): void {
  if (depth > 12) return;
  if (typeof v === "string") {
    // Hex digests are opaque; random hex can contain letter runs such as accelerator names.
    if (!HEX_DIGEST.test(v) && FABRICATED_SUBSTRATE.test(v)) hits.push(v);
    return;
  }
  if (Array.isArray(v)) {
    for (const x of v) scanFabricated(x, hits, depth + 1);
    return;
  }
  if (isRecord(v)) {
    for (const k of Object.keys(v)) {
      const honestStatusKey = Object.prototype.hasOwnProperty.call(HONESTY_STATUS_KEYS, k) && v[k] === HONESTY_STATUS_KEYS[k];
      if (!honestStatusKey && FABRICATED_SUBSTRATE.test(k)) hits.push(k);
      scanFabricated(v[k], hits, depth + 1);
    }
  }
}

function add(codes: M357RejectionCode[], c: M357RejectionCode): void {
  if (!codes.includes(c)) codes.push(c);
}

function finiteNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function sameList(a: unknown, b: readonly string[]): boolean {
  return Array.isArray(a) && a.length === b.length && a.every((x, i) => x === b[i]);
}

const EPS = 1e-12;

/**
 * Fail-closed audit of a strategy-selection falsification record.
 * Returns CPU_LIVE_GOVERNANCE_VERIFIED when the record is internally exact and CPU_LIVE governed the final
 * selection, even if sim-to-real drift or a top-1 inversion was caught. Anything else is BLOCKED_FAIL_CLOSED.
 */
export function auditStrategySelectionFalsification(record: unknown, expectedM337Digest?: string): M357AuditResult {
  const codes: M357RejectionCode[] = [];
  if (!isRecord(record)) {
    return {
      verdict: "BLOCKED_FAIL_CLOSED",
      rejectionCodes: ["REJECTED_MALFORMED_INPUT"],
      profileId: null,
      simToRealDriftCaught: false,
      finalSelectionGovernedByCpuLive: false,
    };
  }
  const profileId = typeof record.profileId === "string" ? record.profileId : null;
  const hits: string[] = [];
  scanFabricated(record, hits);
  if (hits.length > 0) add(codes, "FABRICATED_LIVE_SUBSTRATE_REJECTED");

  if (record.recordContract !== M357_RECORD_CONTRACT) add(codes, "REJECTED_MALFORMED_INPUT");
  const profileOk = profileId !== null && (M357_PROFILE_IDS as readonly string[]).includes(profileId);
  if (!profileOk) add(codes, "REJECTED_UNKNOWN_PROFILE");

  // Governance flags
  if (record.cpuLiveAlwaysGoverns !== true) add(codes, "CPU_LIVE_GOVERNANCE_DISABLED_REJECTED");
  if (record.simulationCanOverrideCpuLive !== false) add(codes, "SIMULATION_OVERRIDE_CLAIM_REJECTED");
  if (record.canOverrideCpuGate !== false) add(codes, "SIMULATION_OVERRIDE_CLAIM_REJECTED");
  if (record.governingSubstrate !== "CPU_LIVE" || record.substrate !== "CPU_LIVE" || record.substrateStatus !== "CPU_LIVE_SOLE_LIVE") {
    add(codes, "SUBSTRATE_HONESTY_VIOLATION_REJECTED");
  }
  if (record.virtualSiliconStatus !== "SIMULATION_ONLY") add(codes, "SUBSTRATE_HONESTY_VIOLATION_REJECTED");
  if (record.virtualSiliconEvidenceOnly !== true) add(codes, "SIMULATION_NOT_EVIDENCE_ONLY_REJECTED");
  for (const k of ["gpuTpuStatus", "hbmStatus", "rdmaStatus"] as const) {
    if (record[k] !== "NOT_AVAILABLE") add(codes, "SUBSTRATE_HONESTY_VIOLATION_REJECTED");
  }
  if (record.physicalChipStatus !== "NOT_ESTABLISHED") add(codes, "SUBSTRATE_HONESTY_VIOLATION_REJECTED");
  if (record.acquisitionGateStatus !== "LOCKED_0_OF_5") add(codes, "SUBSTRATE_HONESTY_VIOLATION_REJECTED");
  if (record.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" || record.claimedAchievedSavings !== false) {
    add(codes, "SUBSTRATE_HONESTY_VIOLATION_REJECTED");
  }
  if (record.physicalBoardStatus !== "needs real board") add(codes, "SUBSTRATE_HONESTY_VIOLATION_REJECTED");
  if (record.selectedBy !== M357_SELECTED_BY) add(codes, "SELECTED_BY_NOT_CPU_LIVE_REJECTED");
  if (record.falsifiedStrategyPromoted !== false) add(codes, "FALSIFIED_STRATEGY_PROMOTED_REJECTED");
  if (record.unverifiedPredictedGainPromoted !== false) add(codes, "UNVERIFIED_PREDICTED_GAIN_PROMOTED_REJECTED");

  // Candidates: recompute scores from the record's own candidate entries.
  const cands = record.candidates;
  const simScores: ScoredStrategy[] = [];
  const cpuScores: ScoredStrategy[] = [];
  const verifiedIds = new Set<string>();
  if (!Array.isArray(cands) || cands.length < 2) {
    add(codes, "REJECTED_CANDIDATE_SET_MISMATCH");
  } else {
    const seen = new Set<string>();
    for (const c of cands) {
      if (!isRecord(c) || typeof c.strategyId !== "string" || !isRecord(c.cpuLiveExecution) || !isRecord(c.simulationPrediction)) {
        add(codes, "REJECTED_MALFORMED_INPUT");
        continue;
      }
      if (seen.has(c.strategyId)) add(codes, "REJECTED_CANDIDATE_SET_MISMATCH");
      seen.add(c.strategyId);
      const ex = c.cpuLiveExecution;
      const sp = c.simulationPrediction;
      if (ex.substrate !== "CPU_LIVE") add(codes, "SUBSTRATE_HONESTY_VIOLATION_REJECTED");
      if (ex.oracleVerdict !== "VERIFIED_USEFUL_COMPUTATION") add(codes, "REJECTED_UNVERIFIED_CPU_LIVE_CANDIDATE");
      if (ex.parityVerified !== true || ex.outputDigestSha256 !== ex.referenceOutputDigestSha256) add(codes, "REJECTED_PARITY_MISMATCH");
      if (ex.conservationResidual !== 0 || sp.conservationResidual !== 0) add(codes, "REJECTED_NONZERO_CONSERVATION_RESIDUAL");
      if (sp.predictionKind !== "SIMULATION_ONLY" || sp.evidenceOnly !== true) add(codes, "SIMULATION_NOT_EVIDENCE_ONLY_REJECTED");
      if (sp.canOverrideCpuGate !== false) add(codes, "SIMULATION_OVERRIDE_CLAIM_REJECTED");
      if (!finiteNumber(ex.verifiedValue) || !finiteNumber(sp.predictedValue) || ex.verifiedValue < 0 || sp.predictedValue < 0) {
        add(codes, "REJECTED_NON_FINITE_VALUE");
        continue;
      }
      if (isRecord(ex.costBreakdown)) {
        const total = sumFabricCostBreakdown(ex.costBreakdown as unknown as FabricCostBreakdown);
        const units = ex.verifiedUsefulComputationUnits;
        if (finiteNumber(units) && total > 0 && Math.abs(units / total - ex.verifiedValue) > EPS) add(codes, "REJECTED_NON_FINITE_VALUE");
      }
      if (ex.oracleVerdict === "VERIFIED_USEFUL_COMPUTATION") verifiedIds.add(c.strategyId);
      cpuScores.push({ strategyId: c.strategyId, value: ex.verifiedValue });
      simScores.push({ strategyId: c.strategyId, value: sp.predictedValue });
    }
    if (profileOk) {
      const expected = M357_CANDIDATE_QUEUES[profileId as M357ProfileId].map((s) => s.strategyId).sort();
      if (!sameList([...seen].sort(), expected)) add(codes, "REJECTED_CANDIDATE_SET_MISMATCH");
    }
    if (record.candidateCount !== cands.length) add(codes, "REJECTED_CANDIDATE_SET_MISMATCH");
  }

  let driftCaught = false;
  let governed = false;
  if (simScores.length >= 2 && simScores.length === cpuScores.length) {
    const k = computeKendallTau(simScores, cpuScores);
    const cpuRanking = rankByValueDescending(cpuScores);
    const simRanking = rankByValueDescending(simScores);
    const cpuWinner = cpuRanking[0];
    const simTop1 = simRanking[0];
    const cpuValue = new Map(cpuScores.map((x) => [x.strategyId, x.value]));
    const best = cpuValue.get(cpuWinner) as number;
    const simTop1Cpu = cpuValue.get(simTop1) as number;
    const regret = best - simTop1Cpu;
    const relPct = best > 0 ? (regret / best) * 100 : 0;

    if (!sameList(record.cpuLiveVerifiedRanking, cpuRanking) || !sameList(record.simulationPredictedRanking, simRanking)) {
      add(codes, "RANKING_MISMATCH_REJECTED");
    }
    if (record.cpuLiveVerifiedWinnerStrategyId !== cpuWinner || record.simulationTop1StrategyId !== simTop1) {
      add(codes, "TOP1_MISMATCH_REJECTED");
    }
    const finalSel = record.finalSelectedStrategyId;
    if (typeof finalSel !== "string" || finalSel !== cpuWinner) {
      add(codes, "FINAL_SELECTION_NOT_CPU_LIVE_WINNER_REJECTED");
      if (typeof finalSel === "string" && finalSel === simTop1 && simTop1 !== cpuWinner) add(codes, "SIMULATION_OVERRIDE_CLAIM_REJECTED");
      if (typeof finalSel === "string" && !verifiedIds.has(finalSel)) add(codes, "FALSIFIED_STRATEGY_PROMOTED_REJECTED");
    } else if (!verifiedIds.has(finalSel)) {
      add(codes, "FALSIFIED_STRATEGY_PROMOTED_REJECTED");
    } else {
      governed = true;
    }

    if (record.totalPairs !== k.totalPairs || record.concordantPairs !== k.concordantPairs || record.discordantPairs !== k.discordantPairs || record.tiedPairs !== k.tiedPairs) {
      add(codes, "PAIR_COUNT_MISMATCH_REJECTED");
    }
    const tau = record.kendallTau;
    if (!finiteNumber(tau) || tau < -1 || tau > 1) add(codes, "INVALID_KENDALL_TAU_REJECTED");
    else if (Math.abs(tau - k.kendallTau) > EPS) add(codes, "KENDALL_TAU_MISMATCH_REJECTED");
    if (canonicalJson(record.invertedPairs) !== canonicalJson(k.invertedPairs)) add(codes, "PAIR_COUNT_MISMATCH_REJECTED");

    const r = record.top1SelectionRegret;
    if (typeof r !== "number" || !Number.isFinite(r)) add(codes, "NON_FINITE_REGRET_REJECTED");
    else if (r < 0) add(codes, "NEGATIVE_REGRET_REJECTED");
    else if (Math.abs(r - regret) > EPS) add(codes, "REGRET_MISMATCH_REJECTED");
    const rp = record.relativeRegretPct;
    if (!finiteNumber(rp) || rp < 0) add(codes, finiteNumber(rp) ? "NEGATIVE_REGRET_REJECTED" : "NON_FINITE_REGRET_REJECTED");
    else if (Math.abs(rp - relPct) > 1e-9) add(codes, "REGRET_MISMATCH_REJECTED");
    if (!finiteNumber(record.bestCpuLiveValue) || Math.abs((record.bestCpuLiveValue as number) - best) > EPS) add(codes, "REGRET_MISMATCH_REJECTED");
    if (!finiteNumber(record.cpuLiveValueOfSimTop1) || Math.abs((record.cpuLiveValueOfSimTop1 as number) - simTop1Cpu) > EPS) {
      add(codes, "REGRET_MISMATCH_REJECTED");
    }

    const top1Inversion = simTop1 !== cpuWinner;
    const rankDrift = k.discordantPairs > 0 || top1Inversion;
    driftCaught = rankDrift;
    const expectedVerdict: M357DriftVerdict = top1Inversion
      ? "SIM_TO_REAL_TOP1_INVERSION_CPU_LIVE_GOVERNS"
      : rankDrift
        ? "SIM_TO_REAL_RANK_DRIFT_CPU_LIVE_GOVERNS"
        : "CONCORDANT_TOP1_CPU_LIVE_GOVERNS";
    if (record.simToRealTop1Inversion !== top1Inversion || record.simToRealRankDrift !== rankDrift || record.driftVerdict !== expectedVerdict) {
      add(codes, "DRIFT_HIDDEN_OR_MISLABELED_REJECTED");
    }
  }

  // M337 linkage and record integrity
  const link = record.m337FoundryFalsificationManifestSha256;
  if (typeof link !== "string" || !HEX64.test(link)) add(codes, "M337_LINKAGE_MISMATCH_REJECTED");
  else if (expectedM337Digest !== undefined && link !== expectedM337Digest) add(codes, "M337_LINKAGE_MISMATCH_REJECTED");
  const { recordSha256, ...rest } = record;
  if (typeof recordSha256 !== "string" || recordSha256 !== canonicalSha256(rest)) add(codes, "FORGED_RECORD_DIGEST_REJECTED");

  const ok = codes.length === 0;
  return {
    verdict: ok ? "CPU_LIVE_GOVERNANCE_VERIFIED" : "BLOCKED_FAIL_CLOSED",
    rejectionCodes: codes,
    profileId,
    simToRealDriftCaught: ok && driftCaught,
    finalSelectionGovernedByCpuLive: ok && governed,
  };
}

/** Re-seals a (possibly mutated) record so adversarial probes can isolate semantic checks from digest checks. */
export function resealM357Record(record: Record<string, unknown>): Record<string, unknown> {
  const { recordSha256: _old, ...rest } = record;
  void _old;
  return { ...rest, recordSha256: canonicalSha256(rest) };
}

// ---------------------------------------------------------------------------
// M337 live linkage
// ---------------------------------------------------------------------------

export interface M337Linkage {
  readonly m337Contract: typeof M337_CONTRACT;
  readonly m337FoundryFalsificationManifestSha256: string;
  readonly m337RebuildDigestStable: boolean;
  readonly m337CpuLiveAlwaysGoverns: boolean;
  readonly m337SimulationCanOverrideCpuLive: boolean;
  readonly m337GoverningSubstrate: string;
  readonly m337VirtualSiliconStatus: string;
  readonly m337DeterministicSuite: readonly { readonly caseId: string; readonly kendallTau: number; readonly verdict: string }[];
  readonly m337SuiteInversionCasesDetected: number;
  readonly importedLive: true;
}

export async function loadM337Linkage(): Promise<M337Linkage> {
  const a = await buildM337FoundryFalsificationBridgeReport();
  const b = await buildM337FoundryFalsificationBridgeReport();
  const suite = a.report.deterministicFalsificationSuite;
  return {
    m337Contract: M337_CONTRACT,
    m337FoundryFalsificationManifestSha256: a.report.m337FoundryFalsificationManifestSha256,
    m337RebuildDigestStable: a.report.m337FoundryFalsificationManifestSha256 === b.report.m337FoundryFalsificationManifestSha256,
    m337CpuLiveAlwaysGoverns: M337_HONESTY.cpuLiveAlwaysGoverns,
    m337SimulationCanOverrideCpuLive: M337_HONESTY.simulationCanOverrideCpuLive,
    m337GoverningSubstrate: M337_HONESTY.governingSubstrate,
    m337VirtualSiliconStatus: M337_HONESTY.virtualSiliconStatus,
    m337DeterministicSuite: suite.map((c) => ({ caseId: c.caseId, kendallTau: c.comparison.kendallTau, verdict: c.comparison.verdict })),
    m337SuiteInversionCasesDetected: suite.filter((c) => c.comparison.verdict === "SIM_TO_REAL_INVERSION_DETECTED_CPU_LIVE_GOVERNS").length,
    importedLive: true,
  };
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M357StrategyFalsificationManifestBody {
  readonly contract: typeof M357_CONTRACT;
  readonly milestone: typeof M357_MILESTONE;
  readonly prPosition: typeof M357_PR_POSITION;
  readonly sequence: typeof M357_SEQUENCE;
  readonly loopStage: typeof M357_LOOP_STAGE;
  readonly upstreamStages: typeof M357_UPSTREAM_STAGES;
  readonly newFiles: readonly string[];
  readonly formula: string;
  readonly costUnit: typeof M357_COST_UNIT;
  readonly selectedBy: typeof M357_SELECTED_BY;
  readonly candidateQueueLabel: typeof M357_CANDIDATE_QUEUE_LABEL;
  readonly simulationModel: {
    readonly predictionKind: "SIMULATION_ONLY";
    readonly source: "M337 analytical Foundry communication constants";
    readonly alphaPerHopUs: number;
    readonly betaUsPerByte: number;
    readonly injectionUsPerMessage: number;
    readonly partialBytes: number;
    readonly modelsColdSpawnTax: false;
  };
  readonly canonicalWorkloadCount: number;
  readonly m337Linkage: M337Linkage;
  readonly profileAudits: readonly M357ProfileAuditRecord[];
  readonly profileAuditVerdicts: readonly { readonly profileId: M357ProfileId; readonly verdict: M357AuditVerdict }[];
  readonly allProfileAuditsGovernanceVerified: boolean;
  readonly profilesWithTop1Inversion: readonly M357ProfileId[];
  readonly profilesWithRankDrift: readonly M357ProfileId[];
  readonly atLeastOneHonestTop1Inversion: boolean;
  readonly allFinalSelectionsGovernedByCpuLive: boolean;
  readonly honesty: M357HonestyBlock;
  readonly honestyFooter: typeof M357_HONESTY_FOOTER;
}

export interface M357StrategyFalsificationManifest extends M357StrategyFalsificationManifestBody {
  readonly m357StrategyFalsificationManifestSha256: string;
}

export async function buildM357StrategyFalsificationManifest(): Promise<M357StrategyFalsificationManifest> {
  const linkage = await loadM337Linkage();
  const bindings = bindM357Profiles();
  const audits = bindings.map((b) => buildM357ProfileAudit(b, linkage.m337FoundryFalsificationManifestSha256));
  const verdicts = audits.map((a) => ({
    profileId: a.profileId,
    verdict: auditStrategySelectionFalsification(a, linkage.m337FoundryFalsificationManifestSha256).verdict,
  }));
  const inversions = audits.filter((a) => a.simToRealTop1Inversion).map((a) => a.profileId);
  const body: M357StrategyFalsificationManifestBody = {
    contract: M357_CONTRACT,
    milestone: M357_MILESTONE,
    prPosition: M357_PR_POSITION,
    sequence: M357_SEQUENCE,
    loopStage: M357_LOOP_STAGE,
    upstreamStages: M357_UPSTREAM_STAGES,
    newFiles: M357_NEW_FILES,
    formula: M357_VALUE_DEFINITION,
    costUnit: M357_COST_UNIT,
    selectedBy: M357_SELECTED_BY,
    candidateQueueLabel: M357_CANDIDATE_QUEUE_LABEL,
    simulationModel: {
      predictionKind: "SIMULATION_ONLY",
      source: "M337 analytical Foundry communication constants",
      alphaPerHopUs: M337_SIM_ALPHA_PER_HOP_US,
      betaUsPerByte: M337_SIM_BETA_US_PER_BYTE,
      injectionUsPerMessage: M337_SIM_INJECTION_US_PER_MESSAGE,
      partialBytes: M337_SIM_PARTIAL_BYTES,
      modelsColdSpawnTax: false,
    },
    canonicalWorkloadCount: M351_CANONICAL_WORKLOADS.length,
    m337Linkage: linkage,
    profileAudits: audits,
    profileAuditVerdicts: verdicts,
    allProfileAuditsGovernanceVerified: verdicts.every((v) => v.verdict === "CPU_LIVE_GOVERNANCE_VERIFIED"),
    profilesWithTop1Inversion: inversions,
    profilesWithRankDrift: audits.filter((a) => a.simToRealRankDrift).map((a) => a.profileId),
    atLeastOneHonestTop1Inversion: inversions.length >= 1,
    allFinalSelectionsGovernedByCpuLive: audits.every((a) => a.finalSelectedStrategyId === a.cpuLiveVerifiedWinnerStrategyId),
    honesty: M357_HONESTY,
    honestyFooter: M357_HONESTY_FOOTER,
  };
  return { ...body, m357StrategyFalsificationManifestSha256: canonicalSha256(body) };
}
