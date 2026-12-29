import { readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "@/lib/autonomous-heterogeneous-compute/m645-five-term-cpu-instrumentation";
import { importGpuReceipt, loadCommittedGpuReceipt } from "@/lib/autonomous-heterogeneous-compute/m657-nvidia-gpu-receipt";

export const M658_MILESTONE = "M658" as const;

export interface MeasuredAdvantageView {
  readonly milestone: typeof M658_MILESTONE;
  readonly cpuReceiptSha256: string;
  readonly gpuStatus: "NOT_AVAILABLE";
  readonly gpuReceiptSha256: string;
  readonly hostCpuModel: string;
  readonly hostDateIso: string;
  readonly memoryConclusion: string;
  readonly m583M595Linked: false;
  readonly m583M595Reason: string;
  readonly modelledFigureNotice: string;
  readonly heldOut: ReadonlyArray<{
    readonly workloadId: string;
    readonly baselineStrategyId: string;
    readonly baselineMedian: number;
    readonly baselineCiLow: number;
    readonly baselineCiHigh: number;
    readonly coldStrategyId: string;
    readonly coldExecutionMedian: number;
    readonly coldCiLow: number;
    readonly coldCiHigh: number;
    readonly coldVerdict: string;
    readonly coldConstructionMs: number;
    readonly coldTotalN1Ms: number;
    readonly coldBreakEvenNStar: number | null;
    readonly memoryStrategyId: string;
    readonly memoryExecutionMedian: number;
    readonly memoryCiLow: number;
    readonly memoryCiHigh: number;
    readonly memoryVerdict: string;
    readonly memoryConstructionMs: number;
    readonly memoryTotalN1Ms: number;
    readonly memoryBreakEvenNStar: number | null;
    readonly memoryVsColdTotalN1: string;
  }>;
}

interface CpuReceipt {
  readonly receiptSha256: string;
  readonly host: { readonly cpuModel: string; readonly dateIso: string };
  readonly memoryConclusion: string;
  readonly m583M595Link: { readonly reason: string };
  readonly heldOut: ReadonlyArray<{
    readonly workloadId: string;
    readonly memoryVsColdTotalN1: string;
    readonly arms: {
      readonly BASELINE: {
        readonly strategyId: string;
        readonly stats: { readonly median: number; readonly ciLow: number; readonly ciHigh: number };
      };
      readonly SHIYAN_COLD_START: {
        readonly selectedStrategyId: string;
        readonly selectedStats: { readonly median: number; readonly ciLow: number; readonly ciHigh: number };
        readonly verdict: string;
        readonly constructionCostMs: number;
        readonly totalN1Ms: number;
        readonly breakEvenNStar: number | null;
      };
      readonly SHIYAN_MATERIAL_Z_MEMORY: {
        readonly selectedStrategyId: string;
        readonly selectedStats: { readonly median: number; readonly ciLow: number; readonly ciHigh: number };
        readonly verdict: string;
        readonly constructionCostMs: number;
        readonly totalN1Ms: number;
        readonly breakEvenNStar: number | null;
      };
    };
  }>;
}

function readJson(rel: string): unknown {
  return JSON.parse(readFileSync(path.join(process.cwd(), rel), "utf8")) as unknown;
}

export function loadCpuMeasuredReceipt(): CpuReceipt {
  return readJson("src/lib/autonomous-heterogeneous-compute/receipts/m655-cpu-measured-receipt.json") as CpuReceipt;
}

export function verifyCpuReceiptSeal(receipt: CpuReceipt): boolean {
  const { receiptSha256, ...body } = receipt as CpuReceipt & Record<string, unknown>;
  return sha256Canonical(body) === receiptSha256;
}

export function buildMeasuredAdvantageView(): MeasuredAdvantageView {
  const cpu = loadCpuMeasuredReceipt();
  if (!verifyCpuReceiptSeal(cpu)) {
    throw new Error("CPU measured receipt seal mismatch");
  }
  const gpuRaw = loadCommittedGpuReceipt();
  const gpu = importGpuReceipt(gpuRaw);
  if (gpu.acceptedAsRealEvidence) {
    throw new Error("Committed GPU receipt must not be accepted as real evidence in this environment");
  }
  const gpuObj = gpuRaw as { receiptSha256: string; status: string };
  return {
    milestone: M658_MILESTONE,
    cpuReceiptSha256: cpu.receiptSha256,
    gpuStatus: "NOT_AVAILABLE",
    gpuReceiptSha256: gpuObj.receiptSha256,
    hostCpuModel: cpu.host.cpuModel,
    hostDateIso: cpu.host.dateIso,
    memoryConclusion: cpu.memoryConclusion,
    m583M595Linked: false,
    m583M595Reason: cpu.m583M595Link.reason,
    modelledFigureNotice:
      "M645–M654 published Value, MAPE, and gain figures are modelled from reference profiles or baseline-multiplied costs. They are not the measured M655–M658 results.",
    heldOut: cpu.heldOut.map((row) => ({
      workloadId: row.workloadId,
      baselineStrategyId: row.arms.BASELINE.strategyId,
      baselineMedian: row.arms.BASELINE.stats.median,
      baselineCiLow: row.arms.BASELINE.stats.ciLow,
      baselineCiHigh: row.arms.BASELINE.stats.ciHigh,
      coldStrategyId: row.arms.SHIYAN_COLD_START.selectedStrategyId,
      coldExecutionMedian: row.arms.SHIYAN_COLD_START.selectedStats.median,
      coldCiLow: row.arms.SHIYAN_COLD_START.selectedStats.ciLow,
      coldCiHigh: row.arms.SHIYAN_COLD_START.selectedStats.ciHigh,
      coldVerdict: row.arms.SHIYAN_COLD_START.verdict,
      coldConstructionMs: row.arms.SHIYAN_COLD_START.constructionCostMs,
      coldTotalN1Ms: row.arms.SHIYAN_COLD_START.totalN1Ms,
      coldBreakEvenNStar: row.arms.SHIYAN_COLD_START.breakEvenNStar,
      memoryStrategyId: row.arms.SHIYAN_MATERIAL_Z_MEMORY.selectedStrategyId,
      memoryExecutionMedian: row.arms.SHIYAN_MATERIAL_Z_MEMORY.selectedStats.median,
      memoryCiLow: row.arms.SHIYAN_MATERIAL_Z_MEMORY.selectedStats.ciLow,
      memoryCiHigh: row.arms.SHIYAN_MATERIAL_Z_MEMORY.selectedStats.ciHigh,
      memoryVerdict: row.arms.SHIYAN_MATERIAL_Z_MEMORY.verdict,
      memoryConstructionMs: row.arms.SHIYAN_MATERIAL_Z_MEMORY.constructionCostMs,
      memoryTotalN1Ms: row.arms.SHIYAN_MATERIAL_Z_MEMORY.totalN1Ms,
      memoryBreakEvenNStar: row.arms.SHIYAN_MATERIAL_Z_MEMORY.breakEvenNStar,
      memoryVsColdTotalN1: row.memoryVsColdTotalN1,
    })),
  };
}
