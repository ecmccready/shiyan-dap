/**
 * M239: CPU_LIVE <-> SIMULATION_ONLY Residual Evidence-Bridge Engine.
 *
 * Dual-lane evidence packet for Workbench B proof and commercial acceptance:
 *
 *   Lane 1  cpuLiveCommercialEvidence   (substrateMode: "CPU_LIVE")
 *           Genuine paired micro-benchmark on this live host CPU using the real
 *           deterministic M172 CPU kernels (baseline scalar strategy vs optimized
 *           strategy), timed with performance.now() wall-clock latency, verified
 *           bit-exact against the independent M172 reference oracle, with explicit
 *           six-component cost accounting. The commercial core metric
 *           "Verified useful outcomes / Total compute cost" is computed ONLY from
 *           these CPU_LIVE measured observations.
 *
 *   Lane 2  simulationOnlyResidualAnnex (substrateMode: "SIMULATION_ONLY",
 *           evidenceOnly: true, mixedIntoCpuLiveMetrics: false)
 *           Calibrated residual evidence from M233, warped topology summary from
 *           M234, constrained Pareto summary from M235, and recursive experiment
 *           selection summary from M236, organized along CELL -> CLUSTER -> GLOBAL
 *           as added evidence only.
 *
 * Non-mixing: the Lane 1 digest is computed from Lane 1 inputs only; Lane 2 is
 * attached beside it and can never change Lane 1 values, flip a failing CPU_LIVE
 * gate to PASS, or enter the commercial metric. Additive only: imports read-only
 * from modules already on main.
 */
import {
  CPU_STRATEGIES,
  cpuInputSha256,
  exactInt32Equal,
  generateCpuInput,
  independentCpuOracle,
} from "../execution-protocol/cpu-kernels";
import type { WorkloadInput } from "../aethel-v1/workloads";
import {
  BOUNDARY_STRIP,
  CONFIGURED_CPU_RATE,
  PROOF_FAMILY_IDS,
  deepFreeze,
  hashOf,
  round3,
  round6,
  sha256Int32,
  type CpuFamilyId,
} from "../autonomous-optimization-proof/contract";
import { HONEST_BOUNDARIES, SCALE_TIERS, type ScaleTier } from "./contract";
import {
  RESIDUAL_CALIBRATION_CONTRACT,
  runResidualCalibrationEngine,
  type ResidualCalibrationEngineReport,
} from "./residual-calibration";
import {
  CHIP_SCALES,
  M234_DEFAULT_WORKLOAD,
  TOPOLOGY_WARPING_CONTRACT,
  rankWarpedTopologies,
  type TopologyWarpingReport,
} from "./tetrahedral-topology-warping";
import {
  M235_DEFAULT_WORKLOAD,
  PARETO_OPTIMIZER_CONTRACT,
  optimizeParetoFront,
  type ParetoOptimizationReport,
} from "./pareto-multiscale-optimizer";
import {
  EXPERIMENT_SELECTION_CONTRACT,
  runRecursiveExperimentSelection,
  type ExperimentSelectionEngineReport,
} from "./recursive-experiment-selector";
import { STATE_AXES, type WorkloadState } from "./recursive-self-optimizer";

export const RESIDUAL_CPU_LIVE_BRIDGE_CONTRACT = "aethel.residual-cpu-live-evidence-bridge/1" as const;
export const CORE_COMMERCIAL_METRIC = "Verified useful outcomes / Total compute cost" as const;

export type BridgeFailureCode =
  | "PROVENANCE_CONTAMINATION_REJECTED"
  | "CPU_LIVE_PARITY_FAILED"
  | "NON_MIXING_INVARIANT_VIOLATED"
  | "INVALID_CPU_LIVE_LANE_OPTIONS"
  | "UNKNOWN_STRATEGY";

export class ResidualBridgeError extends Error {
  readonly code: BridgeFailureCode;
  constructor(code: BridgeFailureCode, detail: string) {
    super(code + ": " + detail);
    this.name = "ResidualBridgeError";
    this.code = code;
  }
}

// ---------------------------------------------------------------------------
// Honesty envelope
// ---------------------------------------------------------------------------

export interface BridgeHonestyEnvelope {
  readonly liveCustomerExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpu: "NOT_AVAILABLE";
  readonly virtualSilicon: "SIMULATION_ONLY";
  readonly scp4d: "STUB_ONLY";
  readonly physicalChip: "NOT_ESTABLISHED";
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly physicalBoard: "needs real board";
  readonly measuredHardwareAdvantageClaimed: false;
  readonly customerSavingsClaimed: false;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
}

export const BRIDGE_HONESTY: BridgeHonestyEnvelope = deepFreeze({
  liveCustomerExecutionSubstrate: "CPU_LIVE",
  gpuTpu: HONEST_BOUNDARIES.gpuTpu,
  virtualSilicon: HONEST_BOUNDARIES.virtualSilicon,
  scp4d: HONEST_BOUNDARIES.scp4d,
  physicalChip: HONEST_BOUNDARIES.physicalChip,
  acquisitionGate: HONEST_BOUNDARIES.acquisitionGate,
  physicalBoard: "needs real board",
  measuredHardwareAdvantageClaimed: false,
  customerSavingsClaimed: false,
  boundaryStrip: BOUNDARY_STRIP,
});

export const COMMERCIAL_PIPELINE_STAGES: readonly string[] = Object.freeze([
  "Commercial Entry",
  "Workspace A",
  "Workbench B",
  "Proof",
  "Acceptance",
  "Paid Conversion",
  "Workspace A",
]);

// ---------------------------------------------------------------------------
// Lane 1: CPU_LIVE commercial evidence
// ---------------------------------------------------------------------------

export type LaneProvenance =
  | "CPU_LIVE_MEASURED"
  | "SIMULATION_ONLY"
  | "SIMULATION_SYNTHETIC_HARNESS"
  | "VIRTUAL_SILICON_SIMULATION";

export interface CpuLivePairedWorkload {
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly seed: number;
  readonly baselineStrategyId: string;
  readonly optimizedStrategyId: string;
}

/** Fast, deterministic paired workloads over four live CPU families. */
export const DEFAULT_CPU_LIVE_PAIRED_WORKLOADS: readonly CpuLivePairedWorkload[] = Object.freeze([
  { familyId: "int-sort", size: 20000, seed: 239001, baselineStrategyId: "baseline_scalar", optimizedStrategyId: "partitioned_radix" },
  { familyId: "int-matmul", size: 128, seed: 239002, baselineStrategyId: "baseline_scalar", optimizedStrategyId: "blocked_cache_tiled" },
  { familyId: "int-gram", size: 128, seed: 239003, baselineStrategyId: "baseline_scalar", optimizedStrategyId: "transpose_contiguous" },
  { familyId: "modp-convolution", size: 512, seed: 239004, baselineStrategyId: "baseline_scalar", optimizedStrategyId: "partitioned_karatsuba64" },
]);

export interface SixComponentCostAccounting {
  readonly computeTimeMs: number;
  readonly memoryOverheadMs: number;
  readonly verificationParityCostMs: number;
  readonly orchestrationOverheadMs: number;
  readonly serializationOverheadMs: number;
  readonly retryFailureCostMs: number;
  readonly totalComputeCostMs: number;
  readonly totalComputeCostUnits: number;
  readonly rateId: typeof CONFIGURED_CPU_RATE.rateId;
  readonly componentCount: 6;
}

export interface CpuLivePairedRecord {
  readonly pairId: string;
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly seed: number;
  readonly inputSha256: string;
  readonly baselineStrategyId: string;
  readonly optimizedStrategyId: string;
  readonly baselineWallMsMedian: number;
  readonly optimizedWallMsMedian: number;
  readonly repeats: number;
  readonly oracleOutputSha256: string;
  readonly baselineOutputSha256: string;
  readonly optimizedOutputSha256: string;
  readonly baselineBitExact: boolean;
  readonly optimizedBitExact: boolean;
  readonly pairedParityBitExact: boolean;
  readonly verifiedUsefulOutcome: boolean;
  readonly cost: SixComponentCostAccounting;
  readonly provenance: "CPU_LIVE_MEASURED";
  readonly clock: "performance.now";
}

export type CpuLiveGateVerdict = "PASS" | "FAIL";

export interface CpuLiveCommercialEvidencePayload {
  readonly lane: "LANE_1_CPU_LIVE_COMMERCIAL_EVIDENCE";
  readonly substrateMode: "CPU_LIVE";
  readonly provenance: "CPU_LIVE_MEASURED";
  readonly commercialMetric: typeof CORE_COMMERCIAL_METRIC;
  readonly records: readonly CpuLivePairedRecord[];
  readonly pairCount: number;
  readonly verifiedUsefulOutcomes: number;
  readonly totalComputeCostMs: number;
  readonly totalComputeCostUnits: number;
  readonly usefulOutcomesPerComputeCost: number;
  readonly allPairsBitExact: boolean;
  readonly cpuLiveGate: CpuLiveGateVerdict;
  readonly cpuLiveGateReasons: readonly string[];
  readonly measurementNote: "measured on this live host CPU; wall-clock samples vary between runs";
}

export interface CpuLiveCommercialEvidence extends CpuLiveCommercialEvidencePayload {
  readonly digest: string;
}

/** Options accepted by the Lane 1 builder. Unknown provenance values fail closed. */
export interface CpuLiveLaneOptions {
  readonly workloads?: readonly CpuLivePairedWorkload[];
  readonly repeats?: number;
  /** Declared provenance of the Lane 1 source. Anything other than CPU_LIVE_MEASURED is rejected. */
  readonly declaredProvenance?: string;
  /** Optional externally supplied Lane 1 records (e.g. replayed evidence). Checked for contamination. */
  readonly suppliedRecords?: readonly unknown[];
  /** Test-only fault injection: corrupts one optimized output element to prove the parity guard fails closed. */
  readonly injectParityFaultForPairId?: string;
}

const LANE1_ACCEPTED_PROVENANCE = "CPU_LIVE_MEASURED";

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Fail-closed provenance guard for Lane 1. Rejects any declared provenance other
 * than CPU_LIVE_MEASURED, and any supplied record whose provenance or substrate
 * mode is not CPU_LIVE, or that carries simulation markers.
 */
export function assertLane1Provenance(declaredProvenance: unknown, suppliedRecords?: readonly unknown[]): void {
  if (declaredProvenance !== undefined && declaredProvenance !== LANE1_ACCEPTED_PROVENANCE) {
    throw new ResidualBridgeError(
      "PROVENANCE_CONTAMINATION_REJECTED",
      "Lane 1 declared provenance " + JSON.stringify(declaredProvenance) + " is not CPU_LIVE_MEASURED",
    );
  }
  if (suppliedRecords === undefined) return;
  if (!Array.isArray(suppliedRecords)) {
    throw new ResidualBridgeError("PROVENANCE_CONTAMINATION_REJECTED", "supplied Lane 1 records must be an array");
  }
  suppliedRecords.forEach((rec, i) => {
    if (!isRecord(rec)) {
      throw new ResidualBridgeError("PROVENANCE_CONTAMINATION_REJECTED", "supplied Lane 1 record " + i + " is not an object");
    }
    if (rec.provenance !== LANE1_ACCEPTED_PROVENANCE) {
      throw new ResidualBridgeError(
        "PROVENANCE_CONTAMINATION_REJECTED",
        "supplied Lane 1 record " + i + " provenance " + JSON.stringify(rec.provenance) + " is not CPU_LIVE_MEASURED",
      );
    }
    if (rec.substrateMode !== undefined && rec.substrateMode !== "CPU_LIVE") {
      throw new ResidualBridgeError(
        "PROVENANCE_CONTAMINATION_REJECTED",
        "supplied Lane 1 record " + i + " substrateMode " + JSON.stringify(rec.substrateMode) + " is not CPU_LIVE",
      );
    }
    for (const marker of ["simulationOnly", "evidenceOnly", "virtualSilicon", "annexSha256", "simulationOnlyResidualAnnex"]) {
      if (marker in rec) {
        throw new ResidualBridgeError(
          "PROVENANCE_CONTAMINATION_REJECTED",
          "supplied Lane 1 record " + i + " carries simulation marker " + marker,
        );
      }
    }
  });
}

function strategyRun(familyId: CpuFamilyId, strategyId: string): (input: WorkloadInput) => { output: Int32Array } {
  const spec = CPU_STRATEGIES[familyId].find((s) => s.strategyId === strategyId);
  if (!spec) throw new ResidualBridgeError("UNKNOWN_STRATEGY", strategyId + " for " + familyId);
  return spec.run;
}

function medianOf(values: readonly number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function warmUp(workloads: readonly CpuLivePairedWorkload[]): void {
  for (const w of workloads) {
    const small = generateCpuInput(w.familyId, w.familyId === "int-sort" ? 512 : 24, 7);
    strategyRun(w.familyId, w.baselineStrategyId)(small);
    strategyRun(w.familyId, w.optimizedStrategyId)(small);
    independentCpuOracle(w.familyId, small);
  }
}

function measurePair(w: CpuLivePairedWorkload, repeats: number, injectFault: boolean): CpuLivePairedRecord {
  const pairId = w.familyId + "-n" + String(w.size) + "-s" + String(w.seed);

  // Orchestration overhead: resolve strategies and generate the deterministic input.
  const o0 = performance.now();
  const baseline = strategyRun(w.familyId, w.baselineStrategyId);
  const optimized = strategyRun(w.familyId, w.optimizedStrategyId);
  const input = generateCpuInput(w.familyId, w.size, w.seed);
  const inputSha256 = cpuInputSha256(input);
  const o1 = performance.now();

  // Paired execution: alternate order across repeats to balance ordering bias.
  const baseSamples: number[] = [];
  const optSamples: number[] = [];
  let baseOut: Int32Array | null = null;
  let optOut: Int32Array | null = null;
  const timeOne = (fn: (input: WorkloadInput) => { output: Int32Array }): { output: Int32Array; ms: number } => {
    const t0 = performance.now();
    const r = fn(input);
    const t1 = performance.now();
    return { output: r.output, ms: t1 - t0 };
  };
  for (let i = 0; i < repeats; i += 1) {
    if (i % 2 === 0) {
      const b = timeOne(baseline);
      const o = timeOne(optimized);
      baseSamples.push(b.ms);
      optSamples.push(o.ms);
      baseOut = b.output;
      optOut = o.output;
    } else {
      const o = timeOne(optimized);
      const b = timeOne(baseline);
      optSamples.push(o.ms);
      baseSamples.push(b.ms);
      optOut = o.output;
      baseOut = b.output;
    }
  }
  if (!baseOut || !optOut) throw new ResidualBridgeError("INVALID_CPU_LIVE_LANE_OPTIONS", "no execution for " + pairId);
  if (injectFault && optOut.length > 0) {
    const corrupted = new Int32Array(optOut);
    corrupted[0] = (corrupted[0] + 1) | 0;
    optOut = corrupted;
  }

  // Memory overhead: copy input and both outputs (allocation + element copy).
  const m0 = performance.now();
  const copies: Int32Array[] = [];
  for (const key of ["a", "b", "v"] as const) {
    const part = (input as unknown as Record<string, unknown>)[key];
    if (part instanceof Int32Array) copies.push(new Int32Array(part));
  }
  copies.push(new Int32Array(baseOut), new Int32Array(optOut));
  const m1 = performance.now();
  let sink = 0;
  for (const c of copies) sink += c.length;
  if (sink < 0) throw new Error("unreachable");

  // Verification parity cost: independent oracle recomputation + bit-exact comparisons.
  const v0 = performance.now();
  const oracle = independentCpuOracle(w.familyId, input);
  const baselineBitExact = exactInt32Equal(oracle, baseOut);
  const optimizedBitExact = exactInt32Equal(oracle, optOut);
  const pairedParityBitExact = exactInt32Equal(baseOut, optOut);
  const v1 = performance.now();

  // Serialization overhead: SHA-256 of input-independent outputs and oracle.
  const s0 = performance.now();
  const oracleOutputSha256 = sha256Int32(oracle);
  const baselineOutputSha256 = sha256Int32(baseOut);
  const optimizedOutputSha256 = sha256Int32(optOut);
  const s1 = performance.now();

  const verified =
    baselineBitExact &&
    optimizedBitExact &&
    pairedParityBitExact &&
    oracleOutputSha256 === baselineOutputSha256 &&
    oracleOutputSha256 === optimizedOutputSha256;

  const baseMed = medianOf(baseSamples);
  const optMed = medianOf(optSamples);
  const computeTimeMs = baseMed + optMed;
  const memoryOverheadMs = m1 - m0;
  const verificationParityCostMs = v1 - v0;
  const orchestrationOverheadMs = o1 - o0;
  const serializationOverheadMs = s1 - s0;
  // Retry/failure cost: full optimized compute plus verification is charged when parity fails.
  const retryFailureCostMs = verified ? 0 : optMed + verificationParityCostMs;
  const totalComputeCostMs =
    computeTimeMs + memoryOverheadMs + verificationParityCostMs + orchestrationOverheadMs + serializationOverheadMs + retryFailureCostMs;

  return {
    pairId,
    familyId: w.familyId,
    size: w.size,
    seed: w.seed,
    inputSha256,
    baselineStrategyId: w.baselineStrategyId,
    optimizedStrategyId: w.optimizedStrategyId,
    baselineWallMsMedian: round3(baseMed),
    optimizedWallMsMedian: round3(optMed),
    repeats,
    oracleOutputSha256,
    baselineOutputSha256,
    optimizedOutputSha256,
    baselineBitExact,
    optimizedBitExact,
    pairedParityBitExact,
    verifiedUsefulOutcome: verified,
    cost: {
      computeTimeMs: round3(computeTimeMs),
      memoryOverheadMs: round3(memoryOverheadMs),
      verificationParityCostMs: round3(verificationParityCostMs),
      orchestrationOverheadMs: round3(orchestrationOverheadMs),
      serializationOverheadMs: round3(serializationOverheadMs),
      retryFailureCostMs: round3(retryFailureCostMs),
      totalComputeCostMs: round3(totalComputeCostMs),
      totalComputeCostUnits: round6((totalComputeCostMs / 1000) * CONFIGURED_CPU_RATE.costUnitsPerCpuSecond),
      rateId: CONFIGURED_CPU_RATE.rateId,
      componentCount: 6,
    },
    provenance: "CPU_LIVE_MEASURED",
    clock: "performance.now",
  };
}

/** Digest of Lane 1: canonical SHA-256 over the Lane 1 payload only (never any Lane 2 field). */
export function cpuLiveLaneDigest(payload: CpuLiveCommercialEvidencePayload): string {
  return hashOf(payload);
}

/**
 * Runs the genuine CPU_LIVE paired micro-benchmark and builds Lane 1.
 * Fails closed on provenance contamination (PROVENANCE_CONTAMINATION_REJECTED)
 * and on any bit-exact parity mismatch (CPU_LIVE_PARITY_FAILED).
 */
export function buildCpuLiveCommercialEvidence(options: CpuLiveLaneOptions = {}): CpuLiveCommercialEvidence {
  assertLane1Provenance(options.declaredProvenance, options.suppliedRecords);
  const workloads = options.workloads ?? DEFAULT_CPU_LIVE_PAIRED_WORKLOADS;
  const repeats = options.repeats ?? 3;
  if (!Number.isInteger(repeats) || repeats < 1 || repeats > 25 || workloads.length === 0) {
    throw new ResidualBridgeError("INVALID_CPU_LIVE_LANE_OPTIONS", "repeats must be an integer in [1, 25] and workloads non-empty");
  }
  for (const w of workloads) {
    if (!PROOF_FAMILY_IDS.includes(w.familyId) || !Number.isInteger(w.size) || w.size < 2) {
      throw new ResidualBridgeError("INVALID_CPU_LIVE_LANE_OPTIONS", "invalid workload " + JSON.stringify(w));
    }
  }
  warmUp(workloads);
  const records = workloads.map((w) => {
    const pairId = w.familyId + "-n" + String(w.size) + "-s" + String(w.seed);
    return measurePair(w, repeats, options.injectParityFaultForPairId === pairId);
  });
  const failed = records.filter((r) => !r.verifiedUsefulOutcome);
  if (failed.length > 0) {
    throw new ResidualBridgeError(
      "CPU_LIVE_PARITY_FAILED",
      "bit-exact parity failed for " + failed.map((r) => r.pairId).join(", "),
    );
  }
  const verifiedUsefulOutcomes = records.filter((r) => r.verifiedUsefulOutcome).length;
  const totalComputeCostMs = records.reduce((a, r) => a + r.cost.totalComputeCostMs, 0);
  const totalComputeCostUnits = records.reduce((a, r) => a + r.cost.totalComputeCostUnits, 0);
  const reasons: string[] = [];
  if (verifiedUsefulOutcomes !== records.length) reasons.push("UNVERIFIED_OUTCOME_PRESENT");
  if (!(totalComputeCostMs > 0)) reasons.push("NON_POSITIVE_TOTAL_COMPUTE_COST");
  const payload: CpuLiveCommercialEvidencePayload = {
    lane: "LANE_1_CPU_LIVE_COMMERCIAL_EVIDENCE",
    substrateMode: "CPU_LIVE",
    provenance: "CPU_LIVE_MEASURED",
    commercialMetric: CORE_COMMERCIAL_METRIC,
    records,
    pairCount: records.length,
    verifiedUsefulOutcomes,
    totalComputeCostMs: round3(totalComputeCostMs),
    totalComputeCostUnits: round6(totalComputeCostUnits),
    usefulOutcomesPerComputeCost: totalComputeCostUnits > 0 ? round6(verifiedUsefulOutcomes / totalComputeCostUnits) : 0,
    allPairsBitExact: records.every((r) => r.baselineBitExact && r.optimizedBitExact && r.pairedParityBitExact),
    cpuLiveGate: reasons.length === 0 ? "PASS" : "FAIL",
    cpuLiveGateReasons: reasons,
    measurementNote: "measured on this live host CPU; wall-clock samples vary between runs",
  };
  return deepFreeze({ ...payload, digest: cpuLiveLaneDigest(payload) });
}

// ---------------------------------------------------------------------------
// Lane 2: SIMULATION_ONLY residual annex
// ---------------------------------------------------------------------------

export interface SimulationAnnexParameters {
  /** M234 workload state used for tetrahedral warping (any change stays inside Lane 2). */
  readonly warpingWorkload?: WorkloadState;
  /** M235 workload state used for the constrained Pareto front. */
  readonly paretoWorkload?: WorkloadState;
}

export interface ScaleAnnexEntry {
  readonly scale: ScaleTier;
  readonly warpedCandidateIds: readonly string[];
  readonly bestWarpedTopology: string | null;
  readonly paretoFrontIds: readonly string[];
}

export interface SimulationOnlyResidualAnnexPayload {
  readonly lane: "LANE_2_SIMULATION_ONLY_RESIDUAL_ANNEX";
  readonly substrateMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly mixedIntoCpuLiveMetrics: false;
  readonly role: "ADDED_EVIDENCE_ONLY";
  readonly multiscaleHierarchy: readonly ScaleTier[];
  readonly perScale: readonly ScaleAnnexEntry[];
  readonly residualCalibration: {
    readonly contract: typeof RESIDUAL_CALIBRATION_CONTRACT;
    readonly milestone: "M233";
    readonly heldOutGateVerdict: string;
    readonly heldOutRmseReference: number;
    readonly heldOutRmseCalibrated: number;
    readonly heldOutRmseImprovementRatio: number;
    readonly coverage95: number;
    readonly riskAdjustedRelativeAdvantageA: number;
    readonly advantageScope: string;
    readonly provenanceCounts: Readonly<Record<string, number>>;
    readonly reportSha256: string;
  };
  readonly topologyWarping: {
    readonly contract: typeof TOPOLOGY_WARPING_CONTRACT;
    readonly milestone: "M234";
    readonly selectedCandidateId: string;
    readonly bestConnectedCandidateId: string;
    readonly candidateCount: number;
    readonly reportSha256: string;
  };
  readonly pareto: {
    readonly contract: typeof PARETO_OPTIMIZER_CONTRACT;
    readonly milestone: "M235";
    readonly status: string;
    readonly paretoFront: readonly string[];
    readonly kneePointId: string | null;
    readonly modeledCommercialSelectionId: string | null;
    readonly hypervolume: number;
    readonly reportSha256: string;
  };
  readonly experimentSelection: {
    readonly contract: typeof EXPERIMENT_SELECTION_CONTRACT;
    readonly milestone: "M236";
    readonly activeCumulativeInfoGain: number;
    readonly baselineCumulativeInfoGain: number;
    readonly activeShrinksUncertaintyFaster: boolean;
    readonly reportSha256: string;
  };
  readonly honesty: BridgeHonestyEnvelope;
}

export interface SimulationOnlyResidualAnnex extends SimulationOnlyResidualAnnexPayload {
  readonly annexSha256: string;
}

function candidateLabel(scale: string, topology: number): string {
  return scale + "/K" + String(topology);
}

/** Builds Lane 2 from M233, M234, M235 and M236 (all SIMULATION_ONLY, deterministic). */
export function buildSimulationOnlyResidualAnnex(params: SimulationAnnexParameters = {}): SimulationOnlyResidualAnnex {
  const m233: ResidualCalibrationEngineReport = runResidualCalibrationEngine();
  const m234: TopologyWarpingReport = rankWarpedTopologies(params.warpingWorkload ?? M234_DEFAULT_WORKLOAD);
  const m235: ParetoOptimizationReport = optimizeParetoFront(params.paretoWorkload ?? M235_DEFAULT_WORKLOAD);
  const m236: ExperimentSelectionEngineReport = runRecursiveExperimentSelection();
  const hierarchy: readonly ScaleTier[] = SCALE_TIERS;
  const perScale: ScaleAnnexEntry[] = hierarchy.map((scale) => {
    const warped = m234.ranking.filter((r) => r.scale === scale);
    const best = warped.length > 0 ? [...warped].sort((a, b) => a.rank - b.rank)[0] : null;
    return {
      scale,
      warpedCandidateIds: warped.map((r) => candidateLabel(r.scale, r.topology)),
      bestWarpedTopology: best ? candidateLabel(best.scale, best.topology) : null,
      paretoFrontIds: m235.paretoFront.filter((id) => id.startsWith(scale + "/")),
    };
  });
  const payload: SimulationOnlyResidualAnnexPayload = {
    lane: "LANE_2_SIMULATION_ONLY_RESIDUAL_ANNEX",
    substrateMode: "SIMULATION_ONLY",
    evidenceOnly: true,
    mixedIntoCpuLiveMetrics: false,
    role: "ADDED_EVIDENCE_ONLY",
    multiscaleHierarchy: hierarchy,
    perScale,
    residualCalibration: {
      contract: RESIDUAL_CALIBRATION_CONTRACT,
      milestone: "M233",
      heldOutGateVerdict: m233.heldOutGate.verdict,
      heldOutRmseReference: m233.heldOutGate.heldOutRmseReference,
      heldOutRmseCalibrated: m233.heldOutGate.heldOutRmseCalibrated,
      heldOutRmseImprovementRatio: m233.heldOutGate.heldOutRmseImprovementRatio,
      coverage95: m233.heldOutGate.coverage95,
      riskAdjustedRelativeAdvantageA: m233.heldOutGate.riskAdjustedRelativeAdvantageA,
      advantageScope: m233.heldOutGate.advantageScope,
      provenanceCounts: m233.heldOutGate.heldOutProvenanceCounts,
      reportSha256: m233.reportSha256,
    },
    topologyWarping: {
      contract: TOPOLOGY_WARPING_CONTRACT,
      milestone: "M234",
      selectedCandidateId: candidateLabel(m234.selected.scale, m234.selected.topology),
      bestConnectedCandidateId: candidateLabel(m234.bestConnected.scale, m234.bestConnected.topology),
      candidateCount: m234.candidateCount,
      reportSha256: m234.reportSha256,
    },
    pareto: {
      contract: PARETO_OPTIMIZER_CONTRACT,
      milestone: "M235",
      status: m235.status,
      paretoFront: m235.paretoFront,
      kneePointId: m235.kneePoint ? m235.kneePoint.candidateId : null,
      modeledCommercialSelectionId: m235.commercialSelection ? m235.commercialSelection.candidateId : null,
      hypervolume: m235.hypervolume.hypervolume,
      reportSha256: m235.reportSha256,
    },
    experimentSelection: {
      contract: EXPERIMENT_SELECTION_CONTRACT,
      milestone: "M236",
      activeCumulativeInfoGain: m236.comparison.activeCumulativeInfoGain,
      baselineCumulativeInfoGain: m236.comparison.baselineCumulativeInfoGain,
      activeShrinksUncertaintyFaster: m236.comparison.activeShrinksUncertaintyFaster,
      reportSha256: m236.reportSha256,
    },
    honesty: BRIDGE_HONESTY,
  };
  return deepFreeze({ ...payload, annexSha256: hashOf(payload) });
}

// ---------------------------------------------------------------------------
// Combined commercial acceptance proof bundle + non-mixing guard
// ---------------------------------------------------------------------------

export type CommercialReadinessVerdict =
  | "CPU_LIVE_COMMERCIAL_EVIDENCE_VERIFIED_SIMULATION_ANNEX_ATTACHED"
  | "CPU_LIVE_GATE_FAILED_NOT_OVERRIDABLE_BY_SIMULATION";

export interface GateNonOverrideProof {
  readonly gateNonOverrideInvariant: true;
  readonly cpuLiveGate: CpuLiveGateVerdict;
  readonly simulationAnnexHeldOutVerdict: string;
  readonly combinedVerdict: CommercialReadinessVerdict;
  readonly simulationCanFlipCpuLiveFailToPass: false;
}

export interface DualLaneResidualEvidencePacket {
  readonly contract: typeof RESIDUAL_CPU_LIVE_BRIDGE_CONTRACT;
  readonly milestone: "M239";
  readonly firstVertical: "COMPUTE_SILICON";
  readonly commercialPipeline: readonly string[];
  readonly cpuLiveCommercialEvidence: CpuLiveCommercialEvidence;
  readonly simulationOnlyResidualAnnex: SimulationOnlyResidualAnnex;
  readonly laneSeparation: {
    readonly lane1DigestInputs: "LANE_1_ONLY";
    readonly lane2DigestInputs: "LANE_2_ONLY";
    readonly mixedIntoCpuLiveMetrics: false;
    readonly commercialMetricSource: "CPU_LIVE_MEASURED_ONLY";
  };
  readonly gateNonOverride: GateNonOverrideProof;
  readonly commercialReadinessVerdict: CommercialReadinessVerdict;
  readonly workloadStateDimension: number;
  readonly honesty: BridgeHonestyEnvelope;
  readonly bridgeSha256: string;
}

function stripDigest(lane: CpuLiveCommercialEvidence): CpuLiveCommercialEvidencePayload {
  const { digest: _digest, ...rest } = lane;
  void _digest;
  return rest;
}

function stripAnnex(annex: SimulationOnlyResidualAnnex): SimulationOnlyResidualAnnexPayload {
  const { annexSha256: _a, ...rest } = annex;
  void _a;
  return rest;
}

function collectKeys(value: unknown, out: Set<string>): void {
  if (Array.isArray(value)) {
    for (const v of value) collectKeys(v, out);
  } else if (isRecord(value)) {
    for (const k of Object.keys(value)) {
      out.add(k);
      collectKeys(value[k], out);
    }
  }
}

const LANE2_ONLY_KEYS: readonly string[] = Object.freeze([
  "annexSha256",
  "simulationOnlyResidualAnnex",
  "residualCalibration",
  "topologyWarping",
  "pareto",
  "experimentSelection",
  "riskAdjustedRelativeAdvantageA",
  "SIMULATION_ONLY",
]);

/**
 * Runtime structural + cryptographic guard proving:
 *  - Lane 1 digest recomputes from Lane 1 payload only and carries no Lane 2 keys,
 *  - Lane 1 provenance/substrate are CPU_LIVE,
 *  - Lane 2 is SIMULATION_ONLY, evidenceOnly, and not mixed into CPU_LIVE metrics,
 *  - the commercial metric equals verifiedUsefulOutcomes / totalComputeCostUnits from Lane 1,
 *  - a failing CPU_LIVE gate is never turned into a verified verdict by the annex.
 */
export function assertNonMixingInvariant(packet: DualLaneResidualEvidencePacket): void {
  const lane1 = packet.cpuLiveCommercialEvidence;
  const lane2 = packet.simulationOnlyResidualAnnex;
  const fail = (detail: string): never => {
    throw new ResidualBridgeError("NON_MIXING_INVARIANT_VIOLATED", detail);
  };
  if (lane1.substrateMode !== "CPU_LIVE" || lane1.provenance !== "CPU_LIVE_MEASURED") {
    throw new ResidualBridgeError("PROVENANCE_CONTAMINATION_REJECTED", "Lane 1 is not CPU_LIVE_MEASURED");
  }
  for (const r of lane1.records) {
    if (r.provenance !== "CPU_LIVE_MEASURED") {
      throw new ResidualBridgeError("PROVENANCE_CONTAMINATION_REJECTED", "Lane 1 record " + r.pairId + " is not CPU_LIVE_MEASURED");
    }
  }
  if (cpuLiveLaneDigest(stripDigest(lane1)) !== lane1.digest) fail("Lane 1 digest does not recompute from Lane 1 payload");
  if (hashOf(stripAnnex(lane2)) !== lane2.annexSha256) fail("Lane 2 digest does not recompute from Lane 2 payload");
  const keys = new Set<string>();
  collectKeys(lane1, keys);
  for (const k of LANE2_ONLY_KEYS) if (keys.has(k)) fail("Lane 1 contains Lane 2 key " + k);
  if (lane2.substrateMode !== "SIMULATION_ONLY" || lane2.evidenceOnly !== true || lane2.mixedIntoCpuLiveMetrics !== false) {
    fail("Lane 2 is not an isolated SIMULATION_ONLY added-evidence annex");
  }
  const expectedMetric =
    lane1.totalComputeCostUnits > 0 ? round6(lane1.verifiedUsefulOutcomes / lane1.totalComputeCostUnits) : 0;
  if (lane1.usefulOutcomesPerComputeCost !== expectedMetric) fail("commercial metric is not derived from Lane 1 alone");
  const verified = lane1.cpuLiveGate === "PASS";
  if (verified && packet.commercialReadinessVerdict !== "CPU_LIVE_COMMERCIAL_EVIDENCE_VERIFIED_SIMULATION_ANNEX_ATTACHED") {
    fail("verdict inconsistent with passing CPU_LIVE gate");
  }
  if (!verified && packet.commercialReadinessVerdict !== "CPU_LIVE_GATE_FAILED_NOT_OVERRIDABLE_BY_SIMULATION") {
    fail("simulation annex overrode a failing CPU_LIVE gate");
  }
  if (packet.gateNonOverride.gateNonOverrideInvariant !== true || packet.gateNonOverride.simulationCanFlipCpuLiveFailToPass !== false) {
    fail("gateNonOverrideInvariant not asserted");
  }
  const { bridgeSha256, ...bundle } = packet;
  if (hashOf(bundle) !== bridgeSha256) fail("bridgeSha256 does not recompute");
}

/**
 * Pure verdict rule: depends on the CPU_LIVE gate only. The annex verdict is
 * recorded for transparency but has no influence on the outcome.
 */
export function commercialVerdictFor(cpuLiveGate: CpuLiveGateVerdict): CommercialReadinessVerdict {
  return cpuLiveGate === "PASS"
    ? "CPU_LIVE_COMMERCIAL_EVIDENCE_VERIFIED_SIMULATION_ANNEX_ATTACHED"
    : "CPU_LIVE_GATE_FAILED_NOT_OVERRIDABLE_BY_SIMULATION";
}

/** Assembles the dual-lane packet from an existing Lane 1 and Lane 2 (no re-measurement). */
export function assembleDualLaneResidualEvidencePacket(
  lane1: CpuLiveCommercialEvidence,
  lane2: SimulationOnlyResidualAnnex,
): DualLaneResidualEvidencePacket {
  const verdict = commercialVerdictFor(lane1.cpuLiveGate);
  const bundle = {
    contract: RESIDUAL_CPU_LIVE_BRIDGE_CONTRACT,
    milestone: "M239" as const,
    firstVertical: "COMPUTE_SILICON" as const,
    commercialPipeline: COMMERCIAL_PIPELINE_STAGES,
    cpuLiveCommercialEvidence: lane1,
    simulationOnlyResidualAnnex: lane2,
    laneSeparation: {
      lane1DigestInputs: "LANE_1_ONLY" as const,
      lane2DigestInputs: "LANE_2_ONLY" as const,
      mixedIntoCpuLiveMetrics: false as const,
      commercialMetricSource: "CPU_LIVE_MEASURED_ONLY" as const,
    },
    gateNonOverride: {
      gateNonOverrideInvariant: true as const,
      cpuLiveGate: lane1.cpuLiveGate,
      simulationAnnexHeldOutVerdict: lane2.residualCalibration.heldOutGateVerdict,
      combinedVerdict: verdict,
      simulationCanFlipCpuLiveFailToPass: false as const,
    },
    commercialReadinessVerdict: verdict,
    workloadStateDimension: STATE_AXES.length,
    honesty: BRIDGE_HONESTY,
  };
  const packet = deepFreeze({ ...bundle, bridgeSha256: hashOf(bundle) });
  assertNonMixingInvariant(packet);
  return packet;
}

export interface BridgeBuildOptions {
  readonly cpuLive?: CpuLiveLaneOptions;
  readonly simulation?: SimulationAnnexParameters;
}

/** End-to-end M239 bridge: measure Lane 1 on the live CPU, build Lane 2, assemble and guard. */
export function buildDualLaneResidualEvidencePacket(options: BridgeBuildOptions = {}): DualLaneResidualEvidencePacket {
  const lane1 = buildCpuLiveCommercialEvidence(options.cpuLive ?? {});
  const lane2 = buildSimulationOnlyResidualAnnex(options.simulation ?? {});
  return assembleDualLaneResidualEvidencePacket(lane1, lane2);
}

export { CHIP_SCALES };
