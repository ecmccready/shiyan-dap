import { createHash } from "node:crypto";
import { sha256Canonical } from "@/lib/autonomous-heterogeneous-compute/m645-five-term-cpu-instrumentation";
import {
  decideVerdict,
  summarizeSamples,
  type SampleStats,
  type Verdict,
} from "@/lib/autonomous-heterogeneous-compute/m655-measured-protocol";

/**
 * M660 - CPU LLM-inference measurement protocol.
 * Reuses M655 sealing, bootstrap intervals, and verdict rules.
 * Metric: total cost per correct result. Composite = wallMs + peakRssMiB.
 */

export const M660_MILESTONE = "M660" as const;
export const M661_MILESTONE = "M661" as const;
export const M662_MILESTONE = "M662" as const;
export const SEARCH_BUDGET_K = 8 as const;
export const TEST2_BUDGET_K = 4 as const;
export const QUALITY_MIN_AGREEMENT = 0.8 as const;
export const QUALITY_REQUIRES_STABLE_GENERATION = true as const;
export const PRESET_NOISE_FLOOR = 0.03 as const;

export const TEST1_ARMS = [
  "DEFAULTS_REPORT_ONLY",
  "EXPERT_TUNED",
  "RANDOM_SEARCH",
  "OPTUNA",
  "SHIYAN_CHIP_OFF",
  "SHIYAN_CHIP_ON",
] as const;

export const TEST2_ARMS = ["NO_MEMORY", "MATERIAL_Z", "SCRAMBLED_Z", "OPTUNA_WARM"] as const;

export const HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

export interface LlmClaim {
  readonly claimId: string;
  readonly leakedHeldOut: boolean;
  readonly unequalBudget: boolean;
  readonly unchargedCost: boolean;
  readonly simulationPresentedAsMeasured: boolean;
  readonly missingArm: boolean;
  readonly mismatchedQuality: boolean;
  readonly hiddenNonWin: boolean;
  readonly defaultsUsedAsMainBaseline: boolean;
}

export function honestLlmClaim(id: string): LlmClaim {
  return {
    claimId: id,
    leakedHeldOut: false,
    unequalBudget: false,
    unchargedCost: false,
    simulationPresentedAsMeasured: false,
    missingArm: false,
    mismatchedQuality: false,
    hiddenNonWin: false,
    defaultsUsedAsMainBaseline: false,
  };
}

export function evaluateLlmClaim(claim: LlmClaim): { accepted: boolean; rejectionCodes: string[] } {
  const rejectionCodes: string[] = [];
  if (claim.leakedHeldOut) rejectionCodes.push("HELD_OUT_LEAK_REJECTED");
  if (claim.unequalBudget) rejectionCodes.push("UNEQUAL_BUDGET_REJECTED");
  if (claim.unchargedCost) rejectionCodes.push("UNCHARGED_COST_REJECTED");
  if (claim.simulationPresentedAsMeasured) rejectionCodes.push("SIMULATION_PRESENTED_AS_MEASURED_REJECTED");
  if (claim.missingArm) rejectionCodes.push("MISSING_ARM_REJECTED");
  if (claim.mismatchedQuality) rejectionCodes.push("MISMATCHED_QUALITY_REJECTED");
  if (claim.hiddenNonWin) rejectionCodes.push("HIDDEN_NON_WIN_REJECTED");
  if (claim.defaultsUsedAsMainBaseline) rejectionCodes.push("DEFAULTS_AS_MAIN_BASELINE_REJECTED");
  return { accepted: rejectionCodes.length === 0, rejectionCodes };
}

export function verifyReceiptSeal(receipt: { receiptSha256: string } & Record<string, unknown>): boolean {
  const { receiptSha256, ...body } = receipt;
  return sha256Canonical(body) === receiptSha256;
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

export { decideVerdict, sha256Canonical, summarizeSamples };
export type { SampleStats, Verdict };
