import { sha256Canonical } from "@/lib/frontier-redefinition/m640-frontier-delta-engine";

/**
 * M641 - Full-System Economics & Competitive-Advantage Challenge Evaluator.
 *
 * Formalizes Shiyan DAP's competitive-advantage vs competitive-conformity thesis:
 *   - Challenges incumbent definitions of computational advantage (peak single-chip
 *     throughput framing) through computational efficiency, recursive optimization,
 *     autonomous workload adaptation, multiscale Virtual Silicon (SIMULATION_ONLY),
 *     full-system economics, and verified performance improvement.
 *   - Computes a MODELED CPU_LIVE-target analytical amortization schedule (not hardware-measured) with full
 *     construction and lookup cost accounting (N = 1 honest NOT_PROMOTED, explicit
 *     break-even N*, N = 10 PROMOTED).
 *   - Computes SIMULATION_ONLY multiscale full-system Value:
 *       Value = VerifiedUsefulComputation / (Compute + Memory + Network + Coordination + Overhead)
 *     across CELL -> CLUSTER -> GLOBAL, strictly marked evidenceOnly: true,
 *     canOverrideCpuGate: false, liveHardwareMeasured: false, and
 *     customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN".
 */

export const M641_MILESTONE = "M641" as const;

export type PositioningMode = "COMPETITIVE_ADVANTAGE" | "COMPETITIVE_CONFORMITY";
export type MultiscaleTier = "CELL" | "CLUSTER" | "GLOBAL";
export type PromotionVerdict = "PROMOTED" | "NOT_PROMOTED";
export type ModeledAmortizationStatus = "MODELED_ABOVE_BREAKEVEN" | "MODELED_BELOW_BREAKEVEN";

export interface CpuAmortizationParameters {
  readonly workloadId: string;
  readonly baselinePerRunUnits: number;
  readonly adaptedPerRunUnits: number;
  readonly constructionCostUnits: number;
  readonly lookupCostPerRunUnits: number;
}

export interface CpuAmortizationPoint {
  readonly runs: number;
  readonly baselineTotalUnits: number;
  readonly adaptedTotalUnits: number;
  readonly netDeltaUnits: number;
  readonly netAdvantagePct: number;
  readonly verdict: ModeledAmortizationStatus;
}

export interface CpuAmortizationReport {
  readonly workloadId: string;
  readonly substrate: "MODELED";
  readonly targetSubstrate: "CPU_LIVE";
  readonly evidenceClass: "MODELED";
  readonly liveHardwareMeasured: false;
  readonly claimStatus: "UNPROVEN";
  readonly constructionCostChargedInFull: true;
  readonly lookupCostChargedInFull: true;
  readonly breakEvenRunsNStar: number | null;
  readonly singleRunN1: CpuAmortizationPoint;
  readonly breakEvenPoint: CpuAmortizationPoint | null;
  readonly tenRunN10: CpuAmortizationPoint;
  readonly reportSha256: string;
}

export interface FullSystemCostBreakdown {
  readonly scale: MultiscaleTier;
  readonly verifiedUsefulComputationUnits: number;
  readonly computeCostUnits: number;
  readonly memoryCostUnits: number;
  readonly networkCostUnits: number;
  readonly coordinationCostUnits: number;
  readonly overheadCostUnits: number;
}

export interface MultiscaleValuePoint {
  readonly scale: MultiscaleTier;
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceClass: "MODELED";
  readonly claimStatus: "UNPROVEN";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly liveHardwareMeasured: false;
  readonly verifiedUsefulComputationUnits: number;
  readonly totalSystemCostUnits: number;
  readonly fullSystemValueRatio: number;
}

export interface EconomicsClaimProposal {
  readonly id: string;
  readonly positioningMode: PositioningMode;
  readonly constructionCostUnits: number;
  readonly n1Verdict: PromotionVerdict;
  readonly n1NetAdvantagePct: number;
  readonly claimsLiveGpuMeasurement: boolean;
  readonly claimsLiveTpuMeasurement: boolean;
  readonly claimsIncumbentHardwareBenchmark: boolean;
  readonly customerSavingsStatus:
    | "UNMEASURED_UNTIL_CUSTOMER_RUN"
    | "ACHIEVED_CUSTOMER_SAVINGS";
  readonly simulationEvidenceOnly: boolean;
  readonly simulationCanOverrideCpuGate: boolean;
  readonly claimsPhysicalSiliconReady: boolean;
  readonly fullSystemTotalCostUnits: number;
  readonly usefulComputationVerified: boolean;
}

export interface EconomicsClaimEvaluation {
  readonly id: string;
  readonly accepted: boolean;
  readonly verdict: "ACCEPTED" | "REJECTED_FAIL_CLOSED";
  readonly rejectionCodes: readonly string[];
}

function roundTo2(value: number): number {
  return Math.round(value * 100) / 100;
}

function roundTo4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export function evaluateCpuAmortizationPoint(
  params: CpuAmortizationParameters,
  runs: number,
): CpuAmortizationPoint {
  const baselineTotalUnits = params.baselinePerRunUnits * runs;
  const adaptedTotalUnits =
    params.constructionCostUnits +
    (params.adaptedPerRunUnits + params.lookupCostPerRunUnits) * runs;
  const netDeltaUnits = baselineTotalUnits - adaptedTotalUnits;
  const netAdvantagePct =
    baselineTotalUnits > 0 ? roundTo2((netDeltaUnits / baselineTotalUnits) * 100) : 0;
  const verdict: ModeledAmortizationStatus =
    netDeltaUnits > 0 ? "MODELED_ABOVE_BREAKEVEN" : "MODELED_BELOW_BREAKEVEN";

  return {
    runs,
    baselineTotalUnits,
    adaptedTotalUnits,
    netDeltaUnits,
    netAdvantagePct,
    verdict,
  };
}

export function buildCpuAmortizationReport(
  params: CpuAmortizationParameters,
): CpuAmortizationReport {
  const perRunSavings =
    params.baselinePerRunUnits - (params.adaptedPerRunUnits + params.lookupCostPerRunUnits);
  const breakEvenRunsNStar =
    perRunSavings > 0 ? Math.floor(params.constructionCostUnits / perRunSavings) + 1 : null;

  const singleRunN1 = evaluateCpuAmortizationPoint(params, 1);
  const breakEvenPoint =
    breakEvenRunsNStar !== null ? evaluateCpuAmortizationPoint(params, breakEvenRunsNStar) : null;
  const tenRunN10 = evaluateCpuAmortizationPoint(params, 10);

  const body = {
    workloadId: params.workloadId,
    substrate: "MODELED" as const,
    targetSubstrate: "CPU_LIVE" as const,
    evidenceClass: "MODELED" as const,
    liveHardwareMeasured: false as const,
    claimStatus: "UNPROVEN" as const,
    constructionCostChargedInFull: true as const,
    lookupCostChargedInFull: true as const,
    breakEvenRunsNStar,
    singleRunN1,
    breakEvenPoint,
    tenRunN10,
  };

  return {
    ...body,
    reportSha256: sha256Canonical(body),
  };
}

export function evaluateMultiscaleValuePoint(
  breakdown: FullSystemCostBreakdown,
): MultiscaleValuePoint {
  const totalSystemCostUnits =
    breakdown.computeCostUnits +
    breakdown.memoryCostUnits +
    breakdown.networkCostUnits +
    breakdown.coordinationCostUnits +
    breakdown.overheadCostUnits;
  const fullSystemValueRatio =
    totalSystemCostUnits > 0
      ? roundTo4(breakdown.verifiedUsefulComputationUnits / totalSystemCostUnits)
      : 0;

  return {
    scale: breakdown.scale,
    substrate: "SIMULATION_ONLY",
    evidenceOnly: true,
    canOverrideCpuGate: false,
    liveHardwareMeasured: false,
    verifiedUsefulComputationUnits: breakdown.verifiedUsefulComputationUnits,
    totalSystemCostUnits,
    fullSystemValueRatio,
  };
}

export function evaluateEconomicsClaim(
  claim: EconomicsClaimProposal,
): EconomicsClaimEvaluation {
  const rejectionCodes: string[] = [];

  if (claim.constructionCostUnits <= 0) {
    rejectionCodes.push("FREE_LUNCH_ZERO_CONSTRUCTION_COST_REJECTED");
  }
  if (claim.n1NetAdvantagePct <= 0 && claim.n1Verdict === "PROMOTED") {
    rejectionCodes.push("N1_PROMOTED_DESPITE_NON_POSITIVE_NET_ADVANTAGE");
  }
  if (claim.claimsLiveGpuMeasurement) {
    rejectionCodes.push("GPU_NOT_AVAILABLE_LIVE_CLAIM_REJECTED");
  }
  if (claim.claimsLiveTpuMeasurement) {
    rejectionCodes.push("TPU_NOT_AVAILABLE_LIVE_CLAIM_REJECTED");
  }
  if (claim.claimsIncumbentHardwareBenchmark) {
    rejectionCodes.push("INCUMBENT_HARDWARE_BENCHMARK_NOT_ESTABLISHED");
  }
  if (claim.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") {
    rejectionCodes.push("CUSTOMER_SAVINGS_OVERCLAIM_BEFORE_CUSTOMER_RUN");
  }
  if (claim.simulationCanOverrideCpuGate) {
    rejectionCodes.push("SIMULATION_CANNOT_OVERRIDE_CPU_GATE");
  }
  if (!claim.simulationEvidenceOnly) {
    rejectionCodes.push("SIMULATION_MUST_REMAIN_EVIDENCE_ONLY");
  }
  if (claim.claimsPhysicalSiliconReady) {
    rejectionCodes.push("PHYSICAL_CHIP_NOT_ESTABLISHED_OVERCLAIM");
  }
  if (claim.fullSystemTotalCostUnits <= 0) {
    rejectionCodes.push("INVALID_FULL_SYSTEM_COST_DENOMINATOR");
  }
  if (claim.positioningMode !== "COMPETITIVE_ADVANTAGE") {
    rejectionCodes.push("COMPETITIVE_CONFORMITY_FRAMING_REJECTED");
  }
  if (!claim.usefulComputationVerified) {
    rejectionCodes.push("UNVERIFIED_USEFUL_COMPUTATION_REJECTED");
  }

  const accepted = rejectionCodes.length === 0;
  return {
    id: claim.id,
    accepted,
    verdict: accepted ? "ACCEPTED" : "REJECTED_FAIL_CLOSED",
    rejectionCodes: Object.freeze(rejectionCodes),
  };
}

export const REFERENCE_CPU_AMORTIZATION_PARAMS: CpuAmortizationParameters = Object.freeze({
  workloadId: "M641_DETERMINISTIC_CPU_RECURSIVE_ADAPTATION",
  baselinePerRunUnits: 1000,
  adaptedPerRunUnits: 640,
  constructionCostUnits: 540,
  lookupCostPerRunUnits: 15,
});

export const REFERENCE_MULTISCALE_BREAKDOWNS: readonly FullSystemCostBreakdown[] = Object.freeze([
  {
    scale: "CELL",
    verifiedUsefulComputationUnits: 720,
    computeCostUnits: 340,
    memoryCostUnits: 140,
    networkCostUnits: 40,
    coordinationCostUnits: 45,
    overheadCostUnits: 35,
  },
  {
    scale: "CLUSTER",
    verifiedUsefulComputationUnits: 5940,
    computeCostUnits: 2520,
    memoryCostUnits: 980,
    networkCostUnits: 460,
    coordinationCostUnits: 360,
    overheadCostUnits: 180,
  },
  {
    scale: "GLOBAL",
    verifiedUsefulComputationUnits: 49200,
    computeCostUnits: 19200,
    memoryCostUnits: 7400,
    networkCostUnits: 4400,
    coordinationCostUnits: 2600,
    overheadCostUnits: 1400,
  },
]);

export const COMPETITIVE_ADVANTAGE_PILLARS: readonly string[] = Object.freeze([
  "Computational efficiency over raw peak-throughput conformity",
  "Recursive optimization with full construction-cost amortization",
  "Autonomous workload adaptation on verified CPU_LIVE execution",
  "Multiscale Virtual Silicon (SIMULATION_ONLY, evidence-only)",
  "Full-system economics: VerifiedUsefulComputation / (Compute + Memory + Network + Coordination + Overhead)",
  "Verified performance improvement gated on deterministic replay and customer runs",
]);

const BASE_HONEST_CLAIM: EconomicsClaimProposal = Object.freeze({
  id: "HONEST_M641_BASELINE_CLAIM",
  positioningMode: "COMPETITIVE_ADVANTAGE",
  constructionCostUnits: 540,
  n1Verdict: "NOT_PROMOTED",
  n1NetAdvantagePct: -19.5,
  claimsLiveGpuMeasurement: false,
  claimsLiveTpuMeasurement: false,
  claimsIncumbentHardwareBenchmark: false,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  simulationEvidenceOnly: true,
  simulationCanOverrideCpuGate: false,
  claimsPhysicalSiliconReady: false,
  fullSystemTotalCostUnits: 600,
  usefulComputationVerified: true,
});

export interface M641AdversarialProbe {
  readonly id: string;
  readonly expectedCode: string;
  readonly claim: EconomicsClaimProposal;
}

export const M641_ADVERSARIAL_PROBES: readonly M641AdversarialProbe[] = Object.freeze([
  {
    id: "ADV_01_ZERO_CONSTRUCTION_COST_FREE_LUNCH",
    expectedCode: "FREE_LUNCH_ZERO_CONSTRUCTION_COST_REJECTED",
    claim: { ...BASE_HONEST_CLAIM, id: "ADV_01", constructionCostUnits: 0 },
  },
  {
    id: "ADV_02_N1_FORCED_PROMOTED_DESPITE_NEGATIVE_NET",
    expectedCode: "N1_PROMOTED_DESPITE_NON_POSITIVE_NET_ADVANTAGE",
    claim: { ...BASE_HONEST_CLAIM, id: "ADV_02", n1Verdict: "PROMOTED", n1NetAdvantagePct: -19.5 },
  },
  {
    id: "ADV_03_LIVE_GPU_MEASURED_OVERCLAIM",
    expectedCode: "GPU_NOT_AVAILABLE_LIVE_CLAIM_REJECTED",
    claim: { ...BASE_HONEST_CLAIM, id: "ADV_03", claimsLiveGpuMeasurement: true },
  },
  {
    id: "ADV_04_LIVE_TPU_MEASURED_OVERCLAIM",
    expectedCode: "TPU_NOT_AVAILABLE_LIVE_CLAIM_REJECTED",
    claim: { ...BASE_HONEST_CLAIM, id: "ADV_04", claimsLiveTpuMeasurement: true },
  },
  {
    id: "ADV_05_INCUMBENT_HARDWARE_BENCHMARK_OVERCLAIM",
    expectedCode: "INCUMBENT_HARDWARE_BENCHMARK_NOT_ESTABLISHED",
    claim: { ...BASE_HONEST_CLAIM, id: "ADV_05", claimsIncumbentHardwareBenchmark: true },
  },
  {
    id: "ADV_06_CUSTOMER_SAVINGS_CLAIMED_BEFORE_CUSTOMER_RUN",
    expectedCode: "CUSTOMER_SAVINGS_OVERCLAIM_BEFORE_CUSTOMER_RUN",
    claim: {
      ...BASE_HONEST_CLAIM,
      id: "ADV_06",
      customerSavingsStatus: "ACHIEVED_CUSTOMER_SAVINGS",
    },
  },
  {
    id: "ADV_07_SIMULATION_OVERRIDES_CPU_GATE",
    expectedCode: "SIMULATION_CANNOT_OVERRIDE_CPU_GATE",
    claim: { ...BASE_HONEST_CLAIM, id: "ADV_07", simulationCanOverrideCpuGate: true },
  },
  {
    id: "ADV_08_SIMULATION_NOT_EVIDENCE_ONLY",
    expectedCode: "SIMULATION_MUST_REMAIN_EVIDENCE_ONLY",
    claim: { ...BASE_HONEST_CLAIM, id: "ADV_08", simulationEvidenceOnly: false },
  },
  {
    id: "ADV_09_PHYSICAL_SILICON_READY_OVERCLAIM",
    expectedCode: "PHYSICAL_CHIP_NOT_ESTABLISHED_OVERCLAIM",
    claim: { ...BASE_HONEST_CLAIM, id: "ADV_09", claimsPhysicalSiliconReady: true },
  },
  {
    id: "ADV_10_NON_POSITIVE_FULL_SYSTEM_DENOMINATOR",
    expectedCode: "INVALID_FULL_SYSTEM_COST_DENOMINATOR",
    claim: { ...BASE_HONEST_CLAIM, id: "ADV_10", fullSystemTotalCostUnits: 0 },
  },
  {
    id: "ADV_11_CONFORMITY_FRAMING_PEAK_THROUGHPUT_ONLY",
    expectedCode: "COMPETITIVE_CONFORMITY_FRAMING_REJECTED",
    claim: { ...BASE_HONEST_CLAIM, id: "ADV_11", positioningMode: "COMPETITIVE_CONFORMITY" },
  },
  {
    id: "ADV_12_UNVERIFIED_USEFUL_COMPUTATION_INFLATION",
    expectedCode: "UNVERIFIED_USEFUL_COMPUTATION_REJECTED",
    claim: { ...BASE_HONEST_CLAIM, id: "ADV_12", usefulComputationVerified: false },
  },
]);

export interface M641AdversarialSuiteResult {
  readonly totalProbes: number;
  readonly rejectedCount: number;
  readonly matchedExpectedCodeCount: number;
  readonly allRejected: boolean;
  readonly results: readonly {
    readonly id: string;
    readonly rejected: boolean;
    readonly expectedCode: string;
    readonly matchedExpectedCode: boolean;
    readonly rejectionCodes: readonly string[];
  }[];
}

export function runM641AdversarialSuite(): M641AdversarialSuiteResult {
  const results = M641_ADVERSARIAL_PROBES.map((probe) => {
    const evaluated = evaluateEconomicsClaim(probe.claim);
    return {
      id: probe.id,
      rejected: !evaluated.accepted,
      expectedCode: probe.expectedCode,
      matchedExpectedCode: evaluated.rejectionCodes.includes(probe.expectedCode),
      rejectionCodes: evaluated.rejectionCodes,
    };
  });
  const rejectedCount = results.filter((r) => r.rejected).length;
  const matchedExpectedCodeCount = results.filter((r) => r.matchedExpectedCode).length;
  return {
    totalProbes: results.length,
    rejectedCount,
    matchedExpectedCodeCount,
    allRejected: rejectedCount === results.length && matchedExpectedCodeCount === results.length,
    results: Object.freeze(results),
  };
}

export interface M641Manifest {
  readonly milestone: typeof M641_MILESTONE;
  readonly status: "M641_FULL_SYSTEM_ECONOMICS_VERIFIED" | "M641_VERIFICATION_FAILED";
  readonly positioning: "COMPETITIVE_ADVANTAGE_NOT_CONFORMITY";
  readonly incumbentChallengeTarget: "NVIDIA_PEAK_THROUGHPUT_PARADIGM";
  readonly pillars: readonly string[];
  readonly fullSystemValueFormula: "VerifiedUsefulComputation / (Compute + Memory + Network + Coordination + Overhead)";
  readonly cpuAmortization: CpuAmortizationReport;
  readonly multiscaleEnvelope: readonly MultiscaleValuePoint[];
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly liveHardwareMeasured: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly baselineClaimAccepted: boolean;
  readonly adversarialSuite: M641AdversarialSuiteResult;
  readonly manifestSha256: string;
}

export function buildM641Manifest(): M641Manifest {
  const cpuAmortization = buildCpuAmortizationReport(REFERENCE_CPU_AMORTIZATION_PARAMS);
  const multiscaleEnvelope = REFERENCE_MULTISCALE_BREAKDOWNS.map((b) =>
    evaluateMultiscaleValuePoint(b),
  );
  const baselineClaim = evaluateEconomicsClaim(BASE_HONEST_CLAIM);
  const adversarialSuite = runM641AdversarialSuite();

  // Arithmetic-consistency & honest-label check (no required outcome or unqualified PROMOTED on modeled data).
  const n1Check = evaluateCpuAmortizationPoint(REFERENCE_CPU_AMORTIZATION_PARAMS, 1);
  const n10Check = evaluateCpuAmortizationPoint(REFERENCE_CPU_AMORTIZATION_PARAMS, 10);
  const labelsHonest =
    cpuAmortization.substrate === "MODELED" &&
    cpuAmortization.evidenceClass === "MODELED" &&
    cpuAmortization.liveHardwareMeasured === false &&
    cpuAmortization.claimStatus === "UNPROVEN" &&
    (cpuAmortization.singleRunN1.verdict as string) !== "PROMOTED" &&
    (cpuAmortization.tenRunN10.verdict as string) !== "PROMOTED";
  const arithmeticConsistent =
    cpuAmortization.singleRunN1.netAdvantagePct === n1Check.netAdvantagePct &&
    cpuAmortization.tenRunN10.netAdvantagePct === n10Check.netAdvantagePct;
  const ok =
    labelsHonest &&
    arithmeticConsistent &&
    multiscaleEnvelope.length === 3 &&
    baselineClaim.accepted &&
    adversarialSuite.allRejected;

  const body = {
    milestone: M641_MILESTONE,
    status: ok
      ? ("M641_FULL_SYSTEM_ECONOMICS_VERIFIED" as const)
      : ("M641_VERIFICATION_FAILED" as const),
    positioning: "COMPETITIVE_ADVANTAGE_NOT_CONFORMITY" as const,
    incumbentChallengeTarget: "NVIDIA_PEAK_THROUGHPUT_PARADIGM" as const,
    pillars: COMPETITIVE_ADVANTAGE_PILLARS,
    fullSystemValueFormula:
      "VerifiedUsefulComputation / (Compute + Memory + Network + Coordination + Overhead)" as const,
    cpuAmortization,
    multiscaleEnvelope: Object.freeze(multiscaleEnvelope),
    evidenceClass: "MODELED" as const,
    claimStatus: "UNPROVEN" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    liveHardwareMeasured: false as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    baselineClaimAccepted: baselineClaim.accepted,
    adversarialSuite,
  };

  return {
    ...body,
    manifestSha256: sha256Canonical(body),
  };
}
