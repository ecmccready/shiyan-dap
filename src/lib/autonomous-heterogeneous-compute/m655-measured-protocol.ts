import { createHash } from "node:crypto";
import { sha256Canonical } from "@/lib/autonomous-heterogeneous-compute/m645-five-term-cpu-instrumentation";

/**
 * M655 - Measured execution protocol.
 *
 * Five physically measured terms, with units and double-counting rules:
 *   Compute       process CPU time of the trial (CLOCK_PROCESS_CPUTIME_ID), milliseconds.
 *                 CPU time is not wall time; wait is not counted here.
 *   Memory        peak resident set of the trial process (getrusage ru_maxrss), kibibytes.
 *                 Converted to MiB only when forming the documented composite cost.
 *   Network       bytes and wall time of AF_INET 127.0.0.1 loopback transfer.
 *                 Labelled LOOPBACK_IPC_NOT_CLUSTER_NETWORK. Never cluster networking.
 *   Coordination  wall time blocked in accept/recv/waitpid, milliseconds.
 *   Overhead      residual wall time after network and coordination waits, covering
 *                 allocation, fill, output write, and process setup inside the trial.
 *
 * Composite cost used only for ranking, with documented conversion:
 *   total = computeCpuMs + memoryPeakRssKb/1024 + networkLoopbackTransferMs
 *           + coordinationWaitMs + overheadMs
 * Memory is a space term converted at 1 MiB = 1 cost unit. Time terms stay in milliseconds.
 * A term that cannot be measured is recorded as unavailable, never as zero or an estimate.
 *
 * Double counting: compute uses CPU time; network and coordination use wait wall time;
 * overhead is the residual. The same interval is not added to two terms.
 */

export const M655_MILESTONE = "M655" as const;
export const NETWORK_LABEL = "LOOPBACK_IPC_NOT_CLUSTER_NETWORK" as const;
export const SEARCH_BUDGET_K = 3 as const;
export const WARMUP_TRIALS = 2 as const;
export const MEASURED_TRIALS = 9 as const;
export const NOISE_FLOOR_RELATIVE = 0.03 as const;
export const GEMM_ATOL = 1e-9 as const;
export const GEMM_RTOL = 1e-12 as const;

export type WorkloadFamily = "gemm" | "repeat-gemm" | "loopback-reduce" | "stream-scan";
export type ArmId = "BASELINE" | "SHIYAN_COLD_START" | "SHIYAN_MATERIAL_Z_MEMORY";
export type Verdict = "PROMOTED" | "NOT_PROMOTED" | "INCONCLUSIVE";
export type TermStatus = "MEASURED" | "UNAVAILABLE";

export interface MeasuredTerm {
  readonly status: TermStatus;
  readonly value: number | null;
  readonly unit: string;
}

export interface FiveTermMeasured {
  readonly compute: MeasuredTerm;
  readonly memory: MeasuredTerm;
  readonly network: MeasuredTerm;
  readonly coordination: MeasuredTerm;
  readonly overhead: MeasuredTerm;
  readonly networkLabel: typeof NETWORK_LABEL;
  readonly compositeCostUnits: number | null;
}

export interface TrialMeasurement {
  readonly workload: WorkloadFamily;
  readonly strategyId: string;
  readonly n: number;
  readonly seed: number;
  readonly repeats: number;
  readonly pid: number;
  readonly computeCpuMs: number;
  readonly memoryPeakRssKb: number;
  readonly networkLoopbackBytes: number;
  readonly networkLoopbackTransferMs: number;
  readonly coordinationWaitMs: number;
  readonly overheadMs: number;
  readonly wallMs: number;
  readonly parentSpawnOverheadMs: number;
  readonly outputSha256: string;
  readonly oracleSha256: string;
  readonly oracleMatched: boolean;
  readonly maxAbsErr: number;
}

export interface SampleStats {
  readonly n: number;
  readonly median: number;
  readonly ciLow: number;
  readonly ciHigh: number;
  readonly mad: number;
}

export interface WorkloadSpec {
  readonly workloadId: string;
  readonly family: WorkloadFamily;
  readonly n: number;
  readonly seed: number;
  readonly repeats: number;
  readonly split: "TUNING" | "HELD_OUT";
}

export const COST_TERM_DEFINITIONS = Object.freeze({
  compute: {
    physical: "CLOCK_PROCESS_CPUTIME_ID of the trial process tree as observed by the child",
    unit: "milliseconds",
  },
  memory: {
    physical: "peak RSS from getrusage(RUSAGE_SELF).ru_maxrss",
    unit: "kibibytes",
  },
  network: {
    physical: "bytes and CLOCK_MONOTONIC time of 127.0.0.1 loopback send/recv",
    unit: "bytes and milliseconds",
    label: NETWORK_LABEL,
  },
  coordination: {
    physical: "CLOCK_MONOTONIC wait in accept, recv completion, and waitpid",
    unit: "milliseconds",
  },
  overhead: {
    physical: "residual trial wall time after network and coordination waits, plus parent spawn wall",
    unit: "milliseconds",
  },
  doubleCounting:
    "Compute is CPU time. Network and coordination are wait wall times. Overhead is residual wall. Memory is peak RSS. No interval is added twice.",
  unavailableRule: "If a term cannot be measured, status=UNAVAILABLE and value=null. Never zero, never an estimate.",
});

export const STRATEGY_CATALOG: Readonly<Record<WorkloadFamily, readonly string[]>> = Object.freeze({
  gemm: Object.freeze([
    "blocked_t16",
    "blocked_t32",
    "blocked_t48",
    "packed_panels",
    "openblas_dgemm",
    "parallel_rows_2",
  ]),
  "repeat-gemm": Object.freeze([
    "blocked_t16",
    "blocked_t32",
    "blocked_t48",
    "packed_panels",
    "openblas_dgemm",
    "parallel_rows_2",
  ]),
  "loopback-reduce": Object.freeze(["single_process_sum", "loopback_2", "loopback_4", "loopback_2_batched"]),
  "stream-scan": Object.freeze(["sequential_scan", "unrolled_scan", "blocked_scan_256", "blocked_scan_1024"]),
});

export const BASELINE_CANDIDATES: Readonly<Record<WorkloadFamily, readonly string[]>> = Object.freeze({
  gemm: Object.freeze(["openblas_dgemm"]),
  "repeat-gemm": Object.freeze(["openblas_dgemm"]),
  "loopback-reduce": Object.freeze(["single_process_sum"]),
  "stream-scan": Object.freeze(["sequential_scan"]),
});

export const BASELINE_DESCRIPTIONS: Readonly<Record<string, string>> = Object.freeze({
  openblas_dgemm:
    "OpenBLAS dgemm, double precision, one thread (openblas_set_num_threads(1)). This is the best available optimized CPU BLAS on the measurement host. Reference Netlib libblas is not treated as the best available baseline.",
  single_process_sum: "Single-process sequential reduction. Strong baseline for an in-memory sum.",
  sequential_scan: "Single-process sequential prefix scan.",
});

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

export function round6(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

export function median(values: readonly number[]): number {
  if (values.length === 0) return Number.NaN;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function mad(values: readonly number[]): number {
  const m = median(values);
  return median(values.map((v) => Math.abs(v - m)));
}

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function bootstrapMedianCi(
  values: readonly number[],
  seed: number,
  draws = 400
): { low: number; high: number } {
  if (values.length === 0) return { low: Number.NaN, high: Number.NaN };
  const rng = mulberry32(seed);
  const stats: number[] = [];
  for (let d = 0; d < draws; d += 1) {
    const sample: number[] = [];
    for (let i = 0; i < values.length; i += 1) {
      sample.push(values[Math.floor(rng() * values.length)]);
    }
    stats.push(median(sample));
  }
  stats.sort((a, b) => a - b);
  const lo = stats[Math.floor(0.025 * (stats.length - 1))];
  const hi = stats[Math.floor(0.975 * (stats.length - 1))];
  return { low: lo, high: hi };
}

export function summarizeSamples(values: readonly number[], seed: number): SampleStats {
  const ci = bootstrapMedianCi(values, seed);
  return {
    n: values.length,
    median: round6(median(values)),
    ciLow: round6(ci.low),
    ciHigh: round6(ci.high),
    mad: round6(mad(values)),
  };
}

export function compositeCost(trial: TrialMeasurement): number {
  return round6(
    trial.computeCpuMs +
      trial.memoryPeakRssKb / 1024 +
      trial.networkLoopbackTransferMs +
      trial.coordinationWaitMs +
      trial.overheadMs +
      trial.parentSpawnOverheadMs
  );
}

export function fiveTermFromTrial(trial: TrialMeasurement): FiveTermMeasured {
  return {
    compute: { status: "MEASURED", value: round6(trial.computeCpuMs), unit: "ms_cpu" },
    memory: { status: "MEASURED", value: round6(trial.memoryPeakRssKb), unit: "KiB_peak_rss" },
    network: {
      status: "MEASURED",
      value: round6(trial.networkLoopbackTransferMs),
      unit: "ms_loopback_transfer",
    },
    coordination: { status: "MEASURED", value: round6(trial.coordinationWaitMs), unit: "ms_wait" },
    overhead: {
      status: "MEASURED",
      value: round6(trial.overheadMs + trial.parentSpawnOverheadMs),
      unit: "ms_residual_plus_spawn",
    },
    networkLabel: NETWORK_LABEL,
    compositeCostUnits: compositeCost(trial),
  };
}

export function decideVerdict(input: {
  readonly baseline: SampleStats;
  readonly candidate: SampleStats;
  readonly oracleMatched: boolean;
}): { verdict: Verdict; relativeImprovement: number; reason: string } {
  if (!input.oracleMatched) {
    return { verdict: "NOT_PROMOTED", relativeImprovement: 0, reason: "ORACLE_MISMATCH" };
  }
  const base = input.baseline.median;
  const cand = input.candidate.median;
  const relativeImprovement = base > 0 ? (base - cand) / base : 0;
  const noise = Math.max(
    NOISE_FLOOR_RELATIVE * base,
    1.4826 * (input.baseline.mad + input.candidate.mad)
  );
  const ciOverlap = !(input.candidate.ciHigh < input.baseline.ciLow || input.baseline.ciHigh < input.candidate.ciLow);
  if (Math.abs(base - cand) <= noise || ciOverlap) {
    return {
      verdict: "NOT_PROMOTED",
      relativeImprovement: round6(relativeImprovement),
      reason: "WITHIN_NOISE_OR_CI_OVERLAP",
    };
  }
  if (cand < base) {
    return {
      verdict: "PROMOTED",
      relativeImprovement: round6(relativeImprovement),
      reason: "MEDIAN_BELOW_BASELINE_OUTSIDE_NOISE",
    };
  }
  return {
    verdict: "NOT_PROMOTED",
    relativeImprovement: round6(relativeImprovement),
    reason: "CANDIDATE_SLOWER_THAN_BASELINE",
  };
}

export function reconcileRepeatability(
  primary: Verdict,
  confirmation: Verdict
): { verdict: Verdict; reason: string } {
  if (primary === confirmation) {
    return { verdict: primary, reason: "PRIMARY_AND_CONFIRMATION_AGREE" };
  }
  return { verdict: "INCONCLUSIVE", reason: "PRIMARY_AND_CONFIRMATION_DISAGREE" };
}

export function breakEvenNStar(constructionCost: number, perRunSaving: number): number | null {
  if (!(perRunSaving > 0) || !Number.isFinite(constructionCost)) return null;
  return Math.floor(constructionCost / perRunSaving) + 1;
}

export interface ProtocolClaim {
  readonly claimId: string;
  readonly derivedFromMultiplier: boolean;
  readonly copiedBaselineTiming: boolean;
  readonly missingTerm: boolean;
  readonly oracleVerified: boolean;
  readonly leakedHeldOut: boolean;
  readonly weakOrMismatchedBaseline: boolean;
  readonly hiddenNonWin: boolean;
  readonly fixturePresentedAsReal: boolean;
  readonly simulationPresentedAsHardware: boolean;
  readonly memoryLeakFromHeldOut: boolean;
  readonly unchargedMemoryCost: boolean;
  readonly unequalSearchBudget: boolean;
  readonly missingArm: boolean;
  readonly gpuResultWithoutDevice: boolean;
}

export function evaluateProtocolClaim(claim: ProtocolClaim): {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
} {
  const rejectionCodes: string[] = [];
  if (claim.derivedFromMultiplier) rejectionCodes.push("MULTIPLIER_DERIVED_COST_REJECTED");
  if (claim.copiedBaselineTiming) rejectionCodes.push("COPIED_BASELINE_TIMING_REJECTED");
  if (claim.missingTerm) rejectionCodes.push("MISSING_COST_TERM_REJECTED");
  if (!claim.oracleVerified) rejectionCodes.push("UNVERIFIED_OUTPUT_REJECTED");
  if (claim.leakedHeldOut) rejectionCodes.push("HELD_OUT_WORKLOAD_LEAK_REJECTED");
  if (claim.weakOrMismatchedBaseline) rejectionCodes.push("WEAK_OR_MISMATCHED_BASELINE_REJECTED");
  if (claim.hiddenNonWin) rejectionCodes.push("HIDDEN_NON_WIN_REJECTED");
  if (claim.fixturePresentedAsReal) rejectionCodes.push("FIXTURE_PRESENTED_AS_REAL_REJECTED");
  if (claim.simulationPresentedAsHardware) rejectionCodes.push("SIMULATION_PRESENTED_AS_HARDWARE_REJECTED");
  if (claim.memoryLeakFromHeldOut) rejectionCodes.push("MEMORY_LEAK_FROM_HELD_OUT_REJECTED");
  if (claim.unchargedMemoryCost) rejectionCodes.push("UNCHARGED_MEMORY_COST_REJECTED");
  if (claim.unequalSearchBudget) rejectionCodes.push("UNEQUAL_SEARCH_BUDGET_REJECTED");
  if (claim.missingArm) rejectionCodes.push("MISSING_OR_HIDDEN_ARM_REJECTED");
  if (claim.gpuResultWithoutDevice) rejectionCodes.push("GPU_RESULT_WITHOUT_DEVICE_REJECTED");
  return { accepted: rejectionCodes.length === 0, rejectionCodes };
}

export function honestClaim(id: string): ProtocolClaim {
  return {
    claimId: id,
    derivedFromMultiplier: false,
    copiedBaselineTiming: false,
    missingTerm: false,
    oracleVerified: true,
    leakedHeldOut: false,
    weakOrMismatchedBaseline: false,
    hiddenNonWin: false,
    fixturePresentedAsReal: false,
    simulationPresentedAsHardware: false,
    memoryLeakFromHeldOut: false,
    unchargedMemoryCost: false,
    unequalSearchBudget: false,
    missingArm: false,
    gpuResultWithoutDevice: false,
  };
}

export { sha256Canonical };
