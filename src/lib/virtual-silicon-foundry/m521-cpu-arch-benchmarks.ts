/**
 * M521: Deterministic CPU_LIVE Proxy Benchmark Suite for Virtual Architectures.
 *
 * M511-M530 Shiyan Virtual Silicon Foundry - Blackwell Reference Architecture & Recursive
 * Architecture Builder, Pass 3, PR 1 of 5.
 *
 * Evaluates a baseline virtual architecture profile (the M393 BASELINE endpoint probe) against an
 * optimized virtual architecture profile (the lowest measured CPU_LIVE cost-ratio probe) for each of
 * the four Compute/Silicon classes: matrix-mult, memory-hierarchy, interconnect-network,
 * llm-inference-runtime.
 *
 * Measured profile cost ratios and exactness come strictly from real CPU_LIVE M393 probes
 * (SHA-256 exact against the class baseline output). The five-term denominator decomposition
 * (Compute + Memory + Network + Coordination + Overhead) uses the M469 class shares and is tagged
 * SIMULATION_ONLY, calibrated to the CPU_LIVE total cost with exact conservation. The
 * equivalent-linear projection of each profile is tagged SIMULATION_ONLY.
 *
 * RMSE stability: held-out CPU_LIVE RMSE of the equivalent-linear model per class (M434 rows),
 * compared with the pure-linear and global-nonlinear comparators; the model-accuracy verdict is
 * PROMOTED only when the equivalent-linear held-out RMSE is strictly below both comparators.
 * The architecture verdict is PROMOTED only when the optimized profile has a strictly lower
 * measured CPU_LIVE cost ratio, a strictly higher five-term Value, and every probe is exact.
 * Non-wins are preserved as measured.
 *
 * canOverrideCpuGate is false. Nothing here is measured on a GPU or on physical silicon.
 */
import {
  calibrateEquivalentLinear,
  classCalibration,

  isRecord,
  predictEquivalentLinear,
  rmseOf,
  round12,
  sha256Json,
  SHA256_RE,
} from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import { runM434ThreeWayAccuracyBenchmark } from "../equivalent-linear-material/m434-three-way-accuracy-benchmark";
import { BENCHMARK_CLASS_IDS, M254_HONESTY_FOOTER, type BenchmarkClassId } from "../production-execution/blackwell-reference-suite";
import { runM393InteriorEstimator, verifyM393EstimatorManifest, type ProbeRecord } from "../nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator";
import { buildM469FiveTermValueManifest, FIVE_TERM_NAMES, type FiveTermName } from "../aethel-asset/m469-five-term-value";

export const VSF_SEQUENCE = "M511-M530 Shiyan Virtual Silicon Foundry - Blackwell Reference Architecture & Recursive Architecture Builder" as const;
export const VSF_HONESTY_FOOTER = M254_HONESTY_FOOTER;

export interface FoundryHonestyBoundary {
  readonly profileA: "CPU_LIVE_SOLE_LIVE_SUBSTRATE";
  readonly profileB: "SIMULATION_ONLY_REFERENCE_ENVELOPE_MODELING";
  readonly profileC: "NOT_ESTABLISHED_PHYSICAL_SILICON";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly liveHardwareMeasured: false;
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly scp4dStatus: "STUB_ONLY";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly physicalBoardStatus: "needs real board";
  readonly zeroHardwareParityOrSpeedupClaim: true;
}

export const FOUNDRY_HONESTY: FoundryHonestyBoundary = Object.freeze({
  profileA: "CPU_LIVE_SOLE_LIVE_SUBSTRATE" as const,
  profileB: "SIMULATION_ONLY_REFERENCE_ENVELOPE_MODELING" as const,
  profileC: "NOT_ESTABLISHED_PHYSICAL_SILICON" as const,
  liveExecutionSubstrate: "CPU_LIVE" as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  virtualSiliconMode: "SIMULATION_ONLY" as const,
  evidenceOnly: true as const,
  canOverrideCpuGate: false as const,
  liveHardwareMeasured: false as const,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  scp4dStatus: "STUB_ONLY" as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  claimedAchievedSavings: false as const,
  acquisitionGate: "LOCKED (0 of 5)" as const,
  physicalBoardStatus: "needs real board" as const,
  zeroHardwareParityOrSpeedupClaim: true as const,
});

export const M521_CONTRACT = "aethel.virtual-silicon-foundry.m521-cpu-only-virtual-arch-benchmarks/1" as const;
export const M521_MILESTONE = "M521" as const;
export const M521_PASS = "PASS_3_CPU_ONLY_BENCHMARKS_ENVELOPE_MATRIX_MERKLE_GATE_API" as const;
export const M521_CLASS_IDS: readonly BenchmarkClassId[] = BENCHMARK_CLASS_IDS;

export type PromotionStatus = "PROMOTED" | "NOT_PROMOTED";

export interface FiveTermProfileValue {
  readonly compute: number;
  readonly memory: number;
  readonly network: number;
  readonly coordination: number;
  readonly overhead: number;
  readonly totalDenominatorCost: number;
  readonly conservationResidual: number;
  readonly verifiedUsefulComputation: number;
  readonly value: number;
  readonly dominantTerm: FiveTermName;
  readonly totalCostSubstrate: "CPU_LIVE";
  readonly decompositionSubstrate: "SIMULATION_ONLY";
}

export interface VirtualArchitectureProfileResult {
  readonly profileId: "BASELINE_VIRTUAL_ARCH" | "OPTIMIZED_VIRTUAL_ARCH";
  readonly sourceProbeId: string;
  readonly sourceSplit: string;
  readonly surfaceCoordinate: number;
  readonly cpuLiveCostRatio: number;
  readonly exactnessVerified: boolean;
  readonly outputSha256: string;
  readonly baselineOutputSha256: string;
  readonly fiveTerm: FiveTermProfileValue;
  readonly equivalentLinearProjectedCostRatio: number;
  readonly equivalentLinearProjectionAbsError: number;
  readonly projectionMode: "SIMULATION_ONLY";
}

export interface ClassRmseStability {
  readonly heldOutCount: number;
  readonly equivalentLinearHeldOutRmse: number;
  readonly pureLinearHeldOutRmse: number;
  readonly globalNonlinearHeldOutRmse: number;
  readonly modelAccuracyVerdict: PromotionStatus;
  readonly deterministicReplayMatch: boolean;
}

export interface ClassVirtualArchBenchmark {
  readonly classId: BenchmarkClassId;
  readonly baseline: VirtualArchitectureProfileResult;
  readonly optimized: VirtualArchitectureProfileResult;
  readonly cpuLiveCostReductionRatio: number;
  readonly fiveTermValueLiftRatio: number;
  readonly rmseStability: ClassRmseStability;
  readonly architectureVerdict: PromotionStatus;
  readonly verdictReason: string;
  readonly recordSha256: string;
}

export interface M521CpuArchBenchmarkManifest {
  readonly contract: typeof M521_CONTRACT;
  readonly milestone: typeof M521_MILESTONE;
  readonly sequence: typeof VSF_SEQUENCE;
  readonly pass: typeof M521_PASS;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly equation: "Value = VerifiedUsefulComputation / (Compute + Memory + Network + Coordination + Overhead)";
  readonly sources: Readonly<{
    m393EstimatorManifestSha256: string;
    m434BenchmarkManifestSha256: string;
    m469FiveTermValueManifestSha256: string;
    equivalentLinearCalibrationDigestSha256: string;
  }>;
  readonly classCount: 4;
  readonly classes: readonly ClassVirtualArchBenchmark[];
  readonly promotedClassIds: readonly BenchmarkClassId[];
  readonly notPromotedClassIds: readonly BenchmarkClassId[];
  readonly modelAccuracyPromotedClassIds: readonly BenchmarkClassId[];
  readonly modelAccuracyNotPromotedClassIds: readonly BenchmarkClassId[];
  readonly allProfilesExactOnCpuLive: boolean;
  readonly allConservationInvariantsHold: boolean;
  readonly promotionRule: string;
  readonly honesty: FoundryHonestyBoundary;
  readonly honestyFooter: typeof VSF_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m521CpuArchBenchmarkManifestSha256: string;
}

export interface M521Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export const M521_PROMOTION_RULE =
  "Architecture PROMOTED only when the optimized virtual architecture profile has a strictly lower measured CPU_LIVE cost ratio than the baseline profile, a strictly higher five-term Value, and every source probe is SHA-256 exact; model accuracy PROMOTED only when the equivalent-linear held-out CPU_LIVE RMSE is strictly below both the pure-linear and global-nonlinear comparators. Otherwise NOT_PROMOTED, recorded as measured." as const;

function fiveTermFor(
  shares: Readonly<Record<FiveTermName, number>>,
  costRatio: number,
  exact: boolean,
): FiveTermProfileValue {
  
  const total = round12(Math.max(costRatio, 1e-12));
  const compute = round12(total * shares.compute);
  const memory = round12(total * shares.memory);
  const network = round12(total * shares.network);
  const coordination = round12(total * shares.coordination);
  const overhead = round12(total - compute - memory - network - coordination);
  const conservationResidual = round12(Math.abs(compute + memory + network + coordination + overhead - total));
  const verifiedUsefulComputation = exact ? 1 : 0;
  const value = round12(verifiedUsefulComputation / total);
  const termMap: Record<FiveTermName, number> = { compute, memory, network, coordination, overhead };
  let dominantTerm: FiveTermName = "compute";
  for (const t of FIVE_TERM_NAMES) if (termMap[t] > termMap[dominantTerm]) dominantTerm = t;
  return Object.freeze({
    compute,
    memory,
    network,
    coordination,
    overhead,
    totalDenominatorCost: total,
    conservationResidual,
    verifiedUsefulComputation,
    value,
    dominantTerm,
    totalCostSubstrate: "CPU_LIVE" as const,
    decompositionSubstrate: "SIMULATION_ONLY" as const,
  });
}

function profileResult(
  profileId: VirtualArchitectureProfileResult["profileId"],
  probe: ProbeRecord,

  shares: Readonly<Record<FiveTermName, number>>,
  projected: number,
): VirtualArchitectureProfileResult {
  return Object.freeze({
    profileId,
    sourceProbeId: probe.probeId,
    sourceSplit: probe.split,
    surfaceCoordinate: probe.surfaceCoordinate,
    cpuLiveCostRatio: round12(probe.liveCostRatio),
    exactnessVerified: probe.exactnessVerified && probe.outputSha256 === probe.baselineOutputSha256,
    outputSha256: probe.outputSha256,
    baselineOutputSha256: probe.baselineOutputSha256,
    fiveTerm: fiveTermFor(shares, probe.liveCostRatio, probe.exactnessVerified),
    equivalentLinearProjectedCostRatio: round12(projected),
    equivalentLinearProjectionAbsError: round12(Math.abs(projected - probe.liveCostRatio)),
    projectionMode: "SIMULATION_ONLY" as const,
  });
}

export function buildM521CpuArchBenchmarkManifest(): M521CpuArchBenchmarkManifest {
  const m393 = runM393InteriorEstimator();
  if (!verifyM393EstimatorManifest(m393).ok) throw new Error("M521: M393 manifest failed verification");
  const cal = calibrateEquivalentLinear();
  const m434 = runM434ThreeWayAccuracyBenchmark();
  const m434Replay = runM434ThreeWayAccuracyBenchmark();
  const m469 = buildM469FiveTermValueManifest();

  const classes: ClassVirtualArchBenchmark[] = [];
  for (const classId of M521_CLASS_IDS) {
    const probes = m393.probes.filter((p) => p.classId === classId);
    for (const p of probes) {
      if (p.substrate !== "CPU_LIVE") throw new Error("M521: non CPU_LIVE probe " + p.probeId);
    }
    const baselineProbe = probes.find((p) => p.role === "BASELINE");
    if (baselineProbe === undefined) throw new Error("M521: missing baseline probe for " + classId);
    let optimizedProbe = baselineProbe;
    for (const p of probes) {
      if (p.liveCostRatio < optimizedProbe.liveCostRatio) optimizedProbe = p;
      else if (p.liveCostRatio === optimizedProbe.liveCostRatio && p.probeId.localeCompare(optimizedProbe.probeId) < 0) optimizedProbe = p;
    }

    const summary = m469.classSummaries.find((c) => c.classId === classId);
    if (summary === undefined) throw new Error("M521: missing M469 summary for " + classId);
    const d = summary.baseline.denominator;
    const shareSum = d.compute + d.memory + d.network + d.coordination + d.overhead;
    const shares: Record<FiveTermName, number> = {
      compute: d.compute / shareSum,
      memory: d.memory / shareSum,
      network: d.network / shareSum,
      coordination: d.coordination / shareSum,
      overhead: d.overhead / shareSum,
    };
    classCalibration(cal, classId);

    const baseline = profileResult(
      "BASELINE_VIRTUAL_ARCH",
      baselineProbe,
      shares,
      predictEquivalentLinear(cal, classId, baselineProbe.surfaceCoordinate),
    );
    const optimized = profileResult(
      "OPTIMIZED_VIRTUAL_ARCH",
      optimizedProbe,
      shares,
      predictEquivalentLinear(cal, classId, optimizedProbe.surfaceCoordinate),
    );

    const held = m434.rows.filter((r) => r.classId === classId);
    const heldReplay = m434Replay.rows.filter((r) => r.classId === classId);
    const elRmse = round12(rmseOf(held.map((r) => r.equivalentLinearPredicted - r.liveCostRatio)));
    const linRmse = round12(rmseOf(held.map((r) => r.pureLinearPredicted - r.liveCostRatio)));
    const nlRmse = round12(rmseOf(held.map((r) => r.globalNonlinearPredicted - r.liveCostRatio)));
    const replayMatch =
      held.length === heldReplay.length &&
      held.every((r, i) => r.recordSha256 === heldReplay[i].recordSha256) &&
      Number.isFinite(elRmse);
    const rmseStability: ClassRmseStability = Object.freeze({
      heldOutCount: held.length,
      equivalentLinearHeldOutRmse: elRmse,
      pureLinearHeldOutRmse: linRmse,
      globalNonlinearHeldOutRmse: nlRmse,
      modelAccuracyVerdict: elRmse < linRmse && elRmse < nlRmse ? ("PROMOTED" as const) : ("NOT_PROMOTED" as const),
      deterministicReplayMatch: replayMatch,
    });

    const costLower = optimized.cpuLiveCostRatio < baseline.cpuLiveCostRatio;
    const valueHigher = optimized.fiveTerm.value > baseline.fiveTerm.value;
    const exact = baseline.exactnessVerified && optimized.exactnessVerified;
    const architectureVerdict: PromotionStatus = costLower && valueHigher && exact ? "PROMOTED" : "NOT_PROMOTED";
    const verdictReason =
      architectureVerdict === "PROMOTED"
        ? "optimized profile measured CPU_LIVE cost ratio strictly lower and five-term Value strictly higher, all probes SHA-256 exact"
        : "optimized profile did not strictly improve measured CPU_LIVE cost ratio and five-term Value with exact probes";

    const body = {
      classId,
      baseline,
      optimized,
      cpuLiveCostReductionRatio: round12(
        (baseline.cpuLiveCostRatio - optimized.cpuLiveCostRatio) / baseline.cpuLiveCostRatio,
      ),
      fiveTermValueLiftRatio: round12(optimized.fiveTerm.value / baseline.fiveTerm.value),
      rmseStability,
      architectureVerdict,
      verdictReason,
    };
    classes.push(Object.freeze({ ...body, recordSha256: sha256Json(body) }));
  }

  const manifestBody = {
    contract: M521_CONTRACT,
    milestone: M521_MILESTONE,
    sequence: VSF_SEQUENCE,
    pass: M521_PASS,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    equation: "Value = VerifiedUsefulComputation / (Compute + Memory + Network + Coordination + Overhead)" as const,
    sources: Object.freeze({
      m393EstimatorManifestSha256: m393.m393EstimatorManifestSha256,
      m434BenchmarkManifestSha256: m434.m434BenchmarkManifestSha256,
      m469FiveTermValueManifestSha256: m469.m469FiveTermValueManifestSha256,
      equivalentLinearCalibrationDigestSha256: cal.calibrationDigestSha256,
    }),
    classCount: 4 as const,
    classes: Object.freeze(classes),
    promotedClassIds: Object.freeze(classes.filter((c) => c.architectureVerdict === "PROMOTED").map((c) => c.classId)),
    notPromotedClassIds: Object.freeze(classes.filter((c) => c.architectureVerdict === "NOT_PROMOTED").map((c) => c.classId)),
    modelAccuracyPromotedClassIds: Object.freeze(
      classes.filter((c) => c.rmseStability.modelAccuracyVerdict === "PROMOTED").map((c) => c.classId),
    ),
    modelAccuracyNotPromotedClassIds: Object.freeze(
      classes.filter((c) => c.rmseStability.modelAccuracyVerdict === "NOT_PROMOTED").map((c) => c.classId),
    ),
    allProfilesExactOnCpuLive: classes.every((c) => c.baseline.exactnessVerified && c.optimized.exactnessVerified),
    allConservationInvariantsHold: classes.every(
      (c) => c.baseline.fiveTerm.conservationResidual <= 1e-9 && c.optimized.fiveTerm.conservationResidual <= 1e-9,
    ),
    promotionRule: M521_PROMOTION_RULE,
    honesty: FOUNDRY_HONESTY,
    honestyFooter: VSF_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };

  return Object.freeze({ ...manifestBody, m521CpuArchBenchmarkManifestSha256: sha256Json(manifestBody) });
}

export function verifyM521CpuArchBenchmarkManifest(candidate: unknown): M521Verification {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m521CpuArchBenchmarkManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_RE.test(claimed) || claimed !== sha256Json(rest)) {
    codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  }
  const live = buildM521CpuArchBenchmarkManifest();
  if (claimed !== live.m521CpuArchBenchmarkManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  const h = candidate.honesty;
  if (!isRecord(h)) codes.push("REJECTED_MALFORMED_HONESTY");
  else {
    if (h.liveExecutionSubstrate !== "CPU_LIVE") codes.push("REJECTED_INVALID_SUBSTRATE");
    if (h.virtualSiliconMode !== "SIMULATION_ONLY") codes.push("REJECTED_INVALID_MODEL_MODE");
    if (h.canOverrideCpuGate !== false) codes.push("REJECTED_CPU_GATE_OVERRIDE");
    if (h.liveHardwareMeasured !== false) codes.push("REJECTED_HARDWARE_OVERCLAIM");
    if (h.claimedAchievedSavings !== false) codes.push("REJECTED_SAVINGS_OVERCLAIM");
  }
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
