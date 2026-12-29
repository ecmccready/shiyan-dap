import { readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "@/lib/autonomous-heterogeneous-compute/m645-five-term-cpu-instrumentation";
import { M670_ARMS, M670_MILESTONE, type M670ArmId } from "@/lib/autonomous-heterogeneous-compute/m670-fair-tuning-protocol";

export interface M670MetricStats {
  readonly n: number;
  readonly median: number;
  readonly ciLow: number;
  readonly ciHigh: number;
  readonly mad: number;
}

export interface M670ArmAggregateView {
  readonly arm: M670ArmId;
  readonly totalSearchRuns: number;
  readonly totalSearchWallMs: number;
  readonly meanSearchWallMsPerModel: number;
  readonly heldOutQualityFailures: number;
  readonly servingWallMedianMs: number;
  readonly servingWallCiLowMs: number;
  readonly servingWallCiHighMs: number;
  readonly servingCpuMedianMs: number;
  readonly servingCpuCiLowMs: number;
  readonly servingCpuCiHighMs: number;
  readonly loadMsMedian: number;
  readonly peakRssKbMedian: number;
  readonly amortizedPrimaryMsByJobs: Readonly<Record<string, number>>;
}

export interface M670FairTuningView {
  readonly milestone: typeof M670_MILESTONE;
  readonly overallVerdict: string;
  readonly receiptSha256: string;
  readonly freezeCommit: string;
  readonly heldOutSeedAfterFreeze: number;
  readonly hostCpuModel: string;
  readonly hostCpuCount: number;
  readonly cpus0to3SeparatePhysicalCores: boolean;
  readonly machineTransfer: string;
  readonly m671ThreeMachineGoalMet: boolean;
  readonly qualityPairDisagreementRate: number;
  readonly qualityTrialFlipRate: number;
  readonly noiseFloor: number;
  readonly searchTrialsLogged: number;
  readonly totalRealServerRequests: number;
  readonly heldOutCasesTotal: number;
  readonly heldOutInconclusiveCases: number;
  readonly bestFreeAlternativeOverall: string;
  readonly heldOutWinsVsDefaults: number;
  readonly heldOutWinsVsBestFree: number;
  readonly breakevenJobsVsDefaults: number | null;
  readonly breakevenJobsVsBestFree: number | null;
  readonly thresholds: {
    readonly reductionVsDefaultsByJobs: Readonly<Record<string, number>>;
    readonly threshold1_10pctVsDefaultsAllJobCounts: boolean;
    readonly relativeReductionVsBestFree: number;
    readonly ciNonOverlappingVsBestFree: boolean;
    readonly threshold2_3pctVsBestFreeOutsideNoise: boolean;
    readonly threshold3_70pctHeldOutWinRate: boolean;
    readonly shiyanQualityFailures: number;
    readonly threshold4_zeroQualityFailures: boolean;
  };
  readonly arms: ReadonlyArray<M670ArmAggregateView>;
  readonly rerunDisclosure: string;
}

export interface M670Receipt {
  readonly receiptKind: string;
  readonly milestone: string;
  readonly receiptSha256: string;
  readonly freezeCommit: string;
  readonly protocolSha256: string;
  readonly heldOutSeedAfterFreeze: number;
  readonly machineTransfer: string;
  readonly m671ThreeMachineGoalMet: boolean;
  readonly customerSavingsStatus: string;
  readonly billingWritesEnabled: boolean;
  readonly autoBillingAllowed: boolean;
  readonly autoMergeAllowed: boolean;
  readonly host: {
    readonly cpuModel: string;
    readonly cpuCount: number;
    readonly cpus0to3SeparatePhysicalCores: boolean;
  };
  readonly aiAdvice: {
    readonly sha256: string;
    readonly alternativesSwappedIn: boolean;
    readonly topologyInspectionDisclosure: string;
  };
  readonly qualityStabilityProof: {
    readonly totalModelSetupPairs: number;
    readonly totalRepeatedEvaluations: number;
    readonly pairDisagreementRate: number;
    readonly trialFlipRate: number;
    readonly passed: boolean;
  };
  readonly noiseFloor: {
    readonly aaRelativeDiff: number;
    readonly establishedFloor: number;
  };
  readonly searchTrials: ReadonlyArray<{
    readonly arm: string;
    readonly modelId: string;
    readonly order: number;
    readonly setupId: string;
    readonly wallMs: number;
    readonly servingWallMs: number | null;
    readonly cpuMs: number | null;
    readonly loadMs: number;
    readonly peakRssKb: number;
    readonly qualityPass: boolean;
    readonly elapsedSearchMs: number;
  }>;
  readonly searchSummaries: Record<string, Record<string, { readonly runsCharged: number; readonly searchWallMs: number }>>;
  readonly heldOutCases: ReadonlyArray<{
    readonly caseId: string;
    readonly modelId: string;
    readonly trafficPattern: string;
    readonly inconclusive?: boolean;
  }>;
  readonly aggregateArms: Record<
    M670ArmId,
    {
      readonly totalSearchRuns: number;
      readonly totalSearchWallMs: number;
      readonly meanSearchWallMsPerModel: number;
      readonly heldOutQualityFailures: number;
      readonly servingWallAcross12Cases: M670MetricStats;
      readonly servingCpuAcross12Cases: M670MetricStats;
      readonly loadMsAcross12Cases: M670MetricStats;
      readonly peakRssKbAcross12Cases: M670MetricStats;
      readonly amortizedPrimaryMsByJobs: Record<string, number>;
    }
  >;
  readonly thresholds: {
    readonly overallVerdict: string;
    readonly reductionVsDefaultsByJobs: Record<string, number>;
    readonly threshold1_10pctVsDefaultsAllJobCounts: boolean;
    readonly bestFreeAlternativeOverall: string;
    readonly relativeReductionVsBestFree: number;
    readonly ciNonOverlappingVsBestFree: boolean;
    readonly threshold2_3pctVsBestFreeOutsideNoise: boolean;
    readonly heldOutWinsVsBestFree: number;
    readonly heldOutWinsVsDefaults: number;
    readonly heldOutCasesTotal: number;
    readonly heldOutInconclusiveCases: number;
    readonly threshold3_70pctHeldOutWinRate: boolean;
    readonly shiyanQualityFailures: number;
    readonly threshold4_zeroQualityFailures: boolean;
    readonly breakevenJobsVsDefaults: number | null;
    readonly breakevenJobsVsBestFree: number | null;
  };
  readonly originalPreRerunHeldOutCases?: ReadonlyArray<unknown>;
  readonly originalPreRerunThresholds?: { readonly overallVerdict: string };
  readonly runnerDefectAndRerunDisclosure: {
    readonly defect: string;
    readonly invalidBlocksIdentifiedBeforeViewingScores: ReadonlyArray<string>;
    readonly inconclusiveBlocksAfterAttempt4: ReadonlyArray<string>;
    readonly originalRawDataPreserved: boolean;
    readonly initialRunPerBlockIdleTimeoutRecorded: boolean;
  };
  readonly totalRealServerRequests: number;
}

export function loadM670FairTuningReceipt(): M670Receipt {
  const raw = readFileSync(
    path.join(process.cwd(), "src/lib/autonomous-heterogeneous-compute/receipts/m670-fair-tuning-receipt.json"),
    "utf8"
  );
  return JSON.parse(raw) as M670Receipt;
}

export function verifyM670ReceiptSeal(receipt: M670Receipt): boolean {
  const { receiptSha256, ...body } = receipt as M670Receipt & Record<string, unknown>;
  return sha256Canonical(body) === receiptSha256;
}

export function buildM670FairTuningView(): M670FairTuningView {
  const receipt = loadM670FairTuningReceipt();
  if (!verifyM670ReceiptSeal(receipt)) {
    throw new Error("M670 fair tuning receipt seal mismatch");
  }
  return {
    milestone: M670_MILESTONE,
    overallVerdict: receipt.thresholds.overallVerdict,
    receiptSha256: receipt.receiptSha256,
    freezeCommit: receipt.freezeCommit,
    heldOutSeedAfterFreeze: receipt.heldOutSeedAfterFreeze,
    hostCpuModel: receipt.host.cpuModel,
    hostCpuCount: receipt.host.cpuCount,
    cpus0to3SeparatePhysicalCores: receipt.host.cpus0to3SeparatePhysicalCores,
    machineTransfer: receipt.machineTransfer,
    m671ThreeMachineGoalMet: receipt.m671ThreeMachineGoalMet,
    qualityPairDisagreementRate: receipt.qualityStabilityProof.pairDisagreementRate,
    qualityTrialFlipRate: receipt.qualityStabilityProof.trialFlipRate,
    noiseFloor: receipt.noiseFloor.establishedFloor,
    searchTrialsLogged: receipt.searchTrials.length,
    totalRealServerRequests: receipt.totalRealServerRequests,
    heldOutCasesTotal: receipt.thresholds.heldOutCasesTotal,
    heldOutInconclusiveCases: receipt.thresholds.heldOutInconclusiveCases,
    bestFreeAlternativeOverall: receipt.thresholds.bestFreeAlternativeOverall,
    heldOutWinsVsDefaults: receipt.thresholds.heldOutWinsVsDefaults,
    heldOutWinsVsBestFree: receipt.thresholds.heldOutWinsVsBestFree,
    breakevenJobsVsDefaults: receipt.thresholds.breakevenJobsVsDefaults,
    breakevenJobsVsBestFree: receipt.thresholds.breakevenJobsVsBestFree,
    thresholds: {
      reductionVsDefaultsByJobs: receipt.thresholds.reductionVsDefaultsByJobs,
      threshold1_10pctVsDefaultsAllJobCounts: receipt.thresholds.threshold1_10pctVsDefaultsAllJobCounts,
      relativeReductionVsBestFree: receipt.thresholds.relativeReductionVsBestFree,
      ciNonOverlappingVsBestFree: receipt.thresholds.ciNonOverlappingVsBestFree,
      threshold2_3pctVsBestFreeOutsideNoise: receipt.thresholds.threshold2_3pctVsBestFreeOutsideNoise,
      threshold3_70pctHeldOutWinRate: receipt.thresholds.threshold3_70pctHeldOutWinRate,
      shiyanQualityFailures: receipt.thresholds.shiyanQualityFailures,
      threshold4_zeroQualityFailures: receipt.thresholds.threshold4_zeroQualityFailures,
    },
    arms: M670_ARMS.map((arm) => {
      const a = receipt.aggregateArms[arm];
      return {
        arm,
        totalSearchRuns: a.totalSearchRuns,
        totalSearchWallMs: a.totalSearchWallMs,
        meanSearchWallMsPerModel: a.meanSearchWallMsPerModel,
        heldOutQualityFailures: a.heldOutQualityFailures,
        servingWallMedianMs: a.servingWallAcross12Cases.median,
        servingWallCiLowMs: a.servingWallAcross12Cases.ciLow,
        servingWallCiHighMs: a.servingWallAcross12Cases.ciHigh,
        servingCpuMedianMs: a.servingCpuAcross12Cases.median,
        servingCpuCiLowMs: a.servingCpuAcross12Cases.ciLow,
        servingCpuCiHighMs: a.servingCpuAcross12Cases.ciHigh,
        loadMsMedian: a.loadMsAcross12Cases.median,
        peakRssKbMedian: a.peakRssKbAcross12Cases.median,
        amortizedPrimaryMsByJobs: a.amortizedPrimaryMsByJobs,
      };
    }),
    rerunDisclosure: receipt.runnerDefectAndRerunDisclosure.defect,
  };
}
