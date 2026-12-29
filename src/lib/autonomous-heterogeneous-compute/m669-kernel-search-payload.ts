import {
  loadCommittedM668Receipt,
  verifyM668ReceiptIntegrity,
  type M668HeldOutReceipt,
} from "@/lib/autonomous-heterogeneous-compute/m668-heldout-kernel-evidence";
import type { Verdict } from "@/lib/autonomous-heterogeneous-compute/m655-measured-protocol";

/**
 * M669 - Read-only API & Studio view for the committed M668 measured C kernel search receipt.
 * Never executes benchmarks at request time.
 */

export const M669_MILESTONE = "M669" as const;

export interface MeasuredKernelSearchRow {
  readonly workloadId: string;
  readonly family: string;
  readonly shapeLabel: string;
  readonly batchCount: number;
  readonly bestBaselineId: string;
  readonly bestBaselineMedianMs: number;
  readonly bestBaselineCiLowMs: number;
  readonly bestBaselineCiHighMs: number;
  readonly evolutionaryMedianMs: number;
  readonly evolutionaryCiLowMs: number;
  readonly evolutionaryCiHighMs: number;
  readonly evolutionaryDeltaPct: number;
  readonly evolutionaryVerdict: Verdict;
  readonly randomMedianMs: number;
  readonly randomCiLowMs: number;
  readonly randomCiHighMs: number;
  readonly randomVerdict: Verdict;
  readonly evolutionaryVsRandomVerdict: Verdict;
  readonly evolutionarySearchCostMs: number;
  readonly evolutionaryBreakEvenRuns: number | "NEVER";
  readonly aaDeltaPct: number;
  readonly aaFalsePositivePromoted: boolean;
}

export interface MeasuredKernelSearchView {
  readonly milestone: typeof M669_MILESTONE;
  readonly evidenceClass: "MEASURED_CPU_LIVE";
  readonly liveHardwareMeasured: true;
  readonly receiptSha256: string;
  readonly policySha256: string;
  readonly heldOutSeed: number;
  readonly seedDrawnAfterPolicyHash: true;
  readonly hostCpuModel: string;
  readonly gccVersion: string;
  readonly openblasVersion: string;
  readonly libxsmmVersion: string;
  readonly libxsmmIncluded: boolean;
  readonly pinnedCore: number | null;
  readonly overallOutcome: string;
  readonly evolutionaryPromotedCount: number;
  readonly workloadsEvaluated: number;
  readonly evolutionaryBeatRandomCount: number;
  readonly aaFalsePositivesCount: number;
  readonly integrityNote: string;
  readonly rerunCommand: string;
  readonly rerunDisclosure: string;
  readonly workloads: readonly MeasuredKernelSearchRow[];
}

export function buildMeasuredKernelSearchView(rootDir: string = process.cwd()): MeasuredKernelSearchView {
  const receipt: M668HeldOutReceipt = loadCommittedM668Receipt(rootDir);
  const check = verifyM668ReceiptIntegrity(receipt);
  if (!check.ok) {
    throw new Error(`Committed M668 receipt failed integrity check: ${check.errors.join(", ")}`);
  }
  return {
    milestone: M669_MILESTONE,
    evidenceClass: receipt.evidenceClass,
    liveHardwareMeasured: receipt.liveHardwareMeasured,
    receiptSha256: receipt.receiptSha256,
    policySha256: receipt.policy.policySha256,
    heldOutSeed: receipt.heldOutSeed,
    seedDrawnAfterPolicyHash: receipt.seedDrawnAfterPolicyHash,
    hostCpuModel: receipt.host.isa.cpuModel,
    gccVersion: receipt.host.isa.gccVersion,
    openblasVersion: receipt.host.libraries.openblasVersion,
    libxsmmVersion: receipt.host.libraries.libxsmmVersion,
    libxsmmIncluded: receipt.host.libraries.libxsmmAvailable,
    pinnedCore: receipt.host.libraries.pinnedCore,
    overallOutcome: receipt.summary.overallOutcome,
    evolutionaryPromotedCount: receipt.summary.evolutionaryPromotedCount,
    workloadsEvaluated: receipt.summary.workloadsEvaluated,
    evolutionaryBeatRandomCount: receipt.summary.evolutionaryBeatRandomCount,
    aaFalsePositivesCount: receipt.summary.aaFalsePositivesCount,
    integrityNote: receipt.integrityNote,
    rerunCommand: receipt.rerunCommand,
    rerunDisclosure: receipt.rerunDisclosure,
    workloads: receipt.workloads.map((w) => ({
      workloadId: w.workload.workloadId,
      family: w.workload.family,
      shapeLabel: `${w.workload.m}x${w.workload.n}x${w.workload.k}`,
      batchCount: w.workload.batchCount,
      bestBaselineId: w.bestBaselineId,
      bestBaselineMedianMs: w.bestBaselinePrimary.median,
      bestBaselineCiLowMs: w.bestBaselinePrimary.ciLow,
      bestBaselineCiHighMs: w.bestBaselinePrimary.ciHigh,
      evolutionaryMedianMs: w.evolutionaryPrimary.median,
      evolutionaryCiLowMs: w.evolutionaryPrimary.ciLow,
      evolutionaryCiHighMs: w.evolutionaryPrimary.ciHigh,
      evolutionaryDeltaPct: w.evolutionaryVsBestBaseline.primaryDeltaPct,
      evolutionaryVerdict: w.evolutionaryVsBestBaseline.verdict,
      randomMedianMs: w.randomPrimary.median,
      randomCiLowMs: w.randomPrimary.ciLow,
      randomCiHighMs: w.randomPrimary.ciHigh,
      randomVerdict: w.randomVsBestBaseline.verdict,
      evolutionaryVsRandomVerdict: w.evolutionaryVsRandom.verdict,
      evolutionarySearchCostMs: w.evolutionaryArm.totalSearchCostMs,
      evolutionaryBreakEvenRuns: w.evolutionaryBreakEvenRuns,
      aaDeltaPct: w.aaTestPrimary.deltaPct,
      aaFalsePositivePromoted: w.aaTestPrimary.falsePositivePromoted,
    })),
  };
}
