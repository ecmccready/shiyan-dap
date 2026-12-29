import { readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "@/lib/autonomous-heterogeneous-compute/m645-five-term-cpu-instrumentation";

export const M663_MILESTONE = "M663" as const;

export interface LlmInferenceAdvantageView {
  readonly milestone: typeof M663_MILESTONE;
  readonly receiptSha256: string;
  readonly hostCpuModel: string;
  readonly hostDateIso: string;
  readonly noiseFloor: number;
  readonly machineTooNoisy: boolean;
  readonly shiyanBeatExpert: boolean;
  readonly shiyanBeatOptuna: boolean;
  readonly optunaWinWithdrawn: boolean;
  readonly correctionNotice: string;
  readonly virtualChipReducedRealRuns: boolean;
  readonly virtualChipRecommendation: string;
  readonly compounding: string;
  readonly machineTransfer: string;
  readonly heldOutPromptSha256: string;
  readonly test1: ReadonlyArray<{
    readonly arm: string;
    readonly setupId: string;
    readonly executionMedian: number | null;
    readonly ciLow: number | null;
    readonly ciHigh: number | null;
    readonly searchWallMs: number;
    readonly totalN1: number | null;
    readonly qualityPass: boolean;
    readonly vsExpert: string | null;
    readonly genTps: number | null;
    readonly peakRssKb: number | null;
    readonly wallMs: number | null;
  }>;
  readonly test2MeanRunsToTarget: {
    readonly noMemory: number | null;
    readonly materialZ: number | null;
    readonly scrambledZ: number | null;
    readonly optunaWarm: number | null;
  };
  readonly shiyanBeatOptunaOnN1: boolean;
  readonly shiyanBeatExpertOnN1: boolean;
}

interface Receipt {
  readonly receiptSha256: string;
  readonly host: { readonly cpuModel: string; readonly dateIso: string };
  readonly noiseFloor: { readonly establishedFloor: number; readonly machineTooNoisy: boolean };
  readonly heldOutPromptSha256: string;
  readonly test1: {
    readonly shiyanBeatExpert: boolean;
    readonly shiyanBeatOptuna: boolean;
    readonly shiyanBeatOptunaOnN1?: boolean;
    readonly shiyanBeatExpertOnN1?: boolean;
    readonly virtualChipReducedRealRuns: boolean;
    readonly virtualChipRecommendation: string;
    readonly heldOutConfirmation: Record<
      string,
      {
        readonly selectedSetupId: string;
        readonly costStats: { readonly median: number; readonly ciLow: number; readonly ciHigh: number } | null;
        readonly searchWallMs: number;
        readonly totalN1: number | null;
        readonly qualityPass: boolean;
        readonly vsExpert: { readonly verdict: string } | null;
        readonly genTpsStats: { readonly median: number } | null;
        readonly peakRssKbStats: { readonly median: number } | null;
        readonly wallStats: { readonly median: number } | null;
      }
    >;
  };
  readonly test2: {
    readonly compounding: string;
    readonly machineTransfer: string;
    readonly meanRunsToTarget: {
      readonly NO_MEMORY: number | null;
      readonly MATERIAL_Z: number | null;
      readonly SCRAMBLED_Z: number | null;
      readonly OPTUNA_WARM: number | null;
    };
  };
}

export function loadLlmInferenceReceipt(): Receipt {
  const raw = readFileSync(
    path.join(process.cwd(), "src/lib/autonomous-heterogeneous-compute/receipts/m660-llm-inference-receipt.json"),
    "utf8"
  );
  return JSON.parse(raw) as Receipt;
}

export function verifyLlmReceiptSeal(receipt: Receipt): boolean {
  const { receiptSha256, ...body } = receipt as Receipt & Record<string, unknown>;
  return sha256Canonical(body) === receiptSha256;
}

export function buildLlmInferenceAdvantageView(): LlmInferenceAdvantageView {
  const receipt = loadLlmInferenceReceipt();
  if (!verifyLlmReceiptSeal(receipt)) {
    throw new Error("LLM inference receipt seal mismatch");
  }
  const arms = [
    "DEFAULTS_REPORT_ONLY",
    "EXPERT_TUNED",
    "RANDOM_SEARCH",
    "OPTUNA",
    "SHIYAN_CHIP_OFF",
    "SHIYAN_CHIP_ON",
  ];
  return {
    milestone: M663_MILESTONE,
    receiptSha256: receipt.receiptSha256,
    hostCpuModel: receipt.host.cpuModel,
    hostDateIso: receipt.host.dateIso,
    noiseFloor: receipt.noiseFloor.establishedFloor,
    machineTooNoisy: receipt.noiseFloor.machineTooNoisy,
    shiyanBeatExpert: receipt.test1.shiyanBeatExpert,
    shiyanBeatOptuna: receipt.test1.shiyanBeatOptuna,
    optunaWinWithdrawn: true,
    correctionNotice:
      "CORRECTION: The M661 PROMOTED verdict vs Optuna is withdrawn. Non-held-out runs on an 8-CPU Linux Xeon host (note: the M660 receipt host had 4 CPUs, so this is not a same-machine reproduction) showed multi-threaded CPU execution (threads=4) causes nondeterministic float reductions at near-tie logits even at temp=0 seed=1; combined with positional word-match min()/stability gating applied only to kv!=f16 (while f16 passed even at 0.25 agreement), this explains why Optuna's lowest-cost candidate (t4_b32_ub16_q8_mmap_q4, 921.25) was rejected while passing for expert and Shiyan. Apparent ~10% gains vs defaults on compositeCost (wallMs + peakRssMiB) are memory-only (283,000 vs 386,528 KiB), not speed (held-out wall medians 590-611 ms overlap). The sealed receipt is retained unchanged.",
    shiyanBeatOptunaOnN1: receipt.test1.shiyanBeatOptunaOnN1 ?? false,
    shiyanBeatExpertOnN1: receipt.test1.shiyanBeatExpertOnN1 ?? false,
    virtualChipReducedRealRuns: receipt.test1.virtualChipReducedRealRuns,
    virtualChipRecommendation: receipt.test1.virtualChipRecommendation,
    compounding: receipt.test2.compounding,
    machineTransfer: receipt.test2.machineTransfer,
    heldOutPromptSha256: receipt.heldOutPromptSha256,
    test1: arms.map((arm) => {
      const row = receipt.test1.heldOutConfirmation[arm];
      return {
        arm,
        setupId: row.selectedSetupId,
        executionMedian: row.costStats?.median ?? null,
        ciLow: row.costStats?.ciLow ?? null,
        ciHigh: row.costStats?.ciHigh ?? null,
        searchWallMs: row.searchWallMs,
        totalN1: row.totalN1,
        qualityPass: row.qualityPass,
        vsExpert: row.vsExpert?.verdict ?? null,
        genTps: row.genTpsStats?.median ?? null,
        peakRssKb: row.peakRssKbStats?.median ?? null,
        wallMs: row.wallStats?.median ?? null,
      };
    }),
    test2MeanRunsToTarget: {
      noMemory: receipt.test2.meanRunsToTarget.NO_MEMORY,
      materialZ: receipt.test2.meanRunsToTarget.MATERIAL_Z,
      scrambledZ: receipt.test2.meanRunsToTarget.SCRAMBLED_Z,
      optunaWarm: receipt.test2.meanRunsToTarget.OPTUNA_WARM,
    },
  };
}
