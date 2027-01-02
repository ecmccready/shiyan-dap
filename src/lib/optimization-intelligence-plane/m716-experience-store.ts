/**
 * M716 Verified-Experience Store & Best-Free-Aware Skip Prior Model (CPU_LIVE):
 *  - Retains M699..M715 verified sealed receipts (SHA-256 checked, 0ms extra billed cost).
 *  - Stores M716 gemm-specialist training evaluations on seeds 71600101..71600108, including
 *    standalone lazy compile+link ms, paired training median, N=100 total cost (100*med + compile),
 *    dynamic admission, and EVERY discarded variant.
 *  - Stores best-free-aware pre-probe skip prior (learned strictly from 716001xx training + prior
 *    sealed M714/M715 held-out experience) AND leave-one-seed-out (LOSO) CV calibration metrics.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import type { BaselineArmId } from "./m686-protocol";
import { sha256Canonical } from "./m686-hash";
import { loadM715VerifiedExperience } from "./m715-experience-store";
import { M716_EXPERIENCE_RECEIPT_REL_PATH, M716_PRIOR_EXPERIENCE_RECEIPTS } from "./m716-protocol";

export type M716Regime = "small_gemm" | "medium_gemm" | "small_fused" | "medium_fused";
export type M716SpecialistClass = "small_gemm" | "medium_gemm" | "fused";

export interface M716VariantEvaluation {
  readonly variantId: string;
  readonly variantMacro: string;
  readonly regime: "small_gemm" | "medium_gemm";
  readonly leverDescription: string;
  readonly standaloneCompileAndLinkMs: number;
  readonly pairedMedianPerJobMs: number;
  readonly pairedMedianBestFreeMs: number;
  readonly pairedMedianGainPct: number;
  readonly minGainPct: number;
  readonly n100TotalCostMs: number;
  readonly n100AmortizedPerJobMs: number;
  readonly bitExactAll: boolean;
  readonly status: "ADMITTED" | "DISCARDED";
  readonly reason: string;
}

export interface M716BestFreeArmStats {
  readonly arm: BaselineArmId;
  readonly count: number;
  readonly meanResidualGainPct: number;
  readonly stdResidualGainPct: number;
  readonly meanMeasuredFreeMs: number;
}

export interface M716BestFreeSkipPrior {
  readonly regime: M716Regime;
  readonly sampleCount: number;
  readonly freeInterceptMs: number;
  readonly freeSlopeMsPerGflop: number;
  readonly shiyanInterceptMs: number;
  readonly shiyanSlopeMsPerGflop: number;
  readonly gainInterceptPct: number;
  readonly gainSlopeOnFreeRatio: number;
  readonly overallResidualStdPct: number;
  readonly byBestFreeArm: Partial<Record<BaselineArmId, M716BestFreeArmStats>>;
  readonly empiricalExpectedProbeMs: number;
}

export interface M716LosoFoldRow {
  readonly seed: number;
  readonly workloadId: string;
  readonly regime: M716Regime;
  readonly bestFreeArm: BaselineArmId;
  readonly measuredBestFreeMs: number;
  readonly predictedGainPct: number;
  readonly lcbGainPct: number;
  readonly probedGainPct: number;
  readonly errorPct: number;
  readonly wouldSkip: boolean;
}

export interface M716SkipPriorLosoValidation {
  readonly folds: number;
  readonly totalWorkloads: number;
  readonly gemmWorkloads: number;
  readonly overallMaePct: number;
  readonly overallRmsePct: number;
  readonly overallBiasPct: number;
  readonly overallPearsonR: number;
  readonly gemmMaePct: number;
  readonly gemmRmsePct: number;
  readonly gemmBiasPct: number;
  readonly gemmPearsonR: number;
  readonly gemmPredictedSkips: number;
  readonly gemmTruePositiveSkips: number;
  readonly gemmFalseSkipsOnStrongWinners: number;
  readonly rows: readonly M716LosoFoldRow[];
}

export interface M716ExperienceReceipt {
  readonly milestone: "M716";
  readonly kind: "M716_LAZY_COMPILE_AND_BEST_FREE_SKIP_EXPERIENCE";
  readonly evidenceLabel: "CPU_LIVE";
  readonly measuredAtUtc: string;
  readonly trainingSeeds: readonly number[];
  readonly fusedKernelSourceSha256: string;
  readonly gemmVariantsSourceSha256: string;
  readonly harnessSourceSha256: string;
  readonly fusedParityBitExactWithM711: boolean;
  readonly costs: {
    readonly hostProfileCoreMs: number;
    readonly preProbeRoutingCoreMs: number;
    readonly lazyCompileByClassMs: {
      readonly small_gemm: number;
      readonly medium_gemm: number;
      readonly fused: number;
    };
  };
  readonly admittedSpecialists: {
    readonly small_gemm: { readonly variantId: string; readonly variantMacro: string };
    readonly medium_gemm: { readonly variantId: string; readonly variantMacro: string };
    readonly small_fused: { readonly variantId: "sy_m711_lean_fused_f" };
    readonly medium_fused: { readonly variantId: "sy_m711_lean_fused_f" };
  };
  readonly variantEvaluations: readonly M716VariantEvaluation[];
  readonly bestFreeSkipPriors: Record<M716Regime, M716BestFreeSkipPrior>;
  readonly losoValidation: M716SkipPriorLosoValidation;
  readonly revalidatedBitExact: boolean;
  readonly receiptSha256: string;
}

export interface M716VerifiedExperienceSummary {
  readonly sealedReceiptCount: number;
  readonly m715HeldoutSha256: string;
  readonly m716ExperienceSha256: string;
  readonly hostProfileCoreMs: number;
  readonly preProbeRoutingCoreMs: number;
  readonly lazyCompileByClassMs: M716ExperienceReceipt["costs"]["lazyCompileByClassMs"];
  readonly admittedSpecialists: M716ExperienceReceipt["admittedSpecialists"];
  readonly discardedVariants: readonly string[];
  readonly bestFreeSkipPriors: M716ExperienceReceipt["bestFreeSkipPriors"];
  readonly losoValidation: M716SkipPriorLosoValidation;
  readonly extraBilledArchiveCostMs: 0;
}

function verifyJsonReceipt<T extends { receiptSha256: string }>(relPath: string): T {
  const full = path.join(process.cwd(), relPath);
  const raw = JSON.parse(readFileSync(full, "utf8")) as T;
  const { receiptSha256, ...body } = raw;
  if (sha256Canonical(body) !== receiptSha256) {
    throw new Error("M716_EXPERIENCE_SHA_MISMATCH: " + relPath);
  }
  return raw;
}

export function loadM716ExperienceReceipt(): M716ExperienceReceipt {
  return verifyJsonReceipt<M716ExperienceReceipt>(M716_EXPERIENCE_RECEIPT_REL_PATH);
}

export function loadM716VerifiedExperience(): M716VerifiedExperienceSummary {
  const m715Exp = loadM715VerifiedExperience();
  const m715Ho = verifyJsonReceipt<{ receiptSha256: string }>(M716_PRIOR_EXPERIENCE_RECEIPTS.m715HeldoutRelPath);
  const m716Exp = loadM716ExperienceReceipt();
  const discarded = m716Exp.variantEvaluations
    .filter((v) => v.status === "DISCARDED")
    .map((v) => v.regime + ":" + v.variantId);
  return {
    sealedReceiptCount: m715Exp.sealedReceiptCount + 1,
    m715HeldoutSha256: m715Ho.receiptSha256,
    m716ExperienceSha256: m716Exp.receiptSha256,
    hostProfileCoreMs: m716Exp.costs.hostProfileCoreMs,
    preProbeRoutingCoreMs: m716Exp.costs.preProbeRoutingCoreMs,
    lazyCompileByClassMs: m716Exp.costs.lazyCompileByClassMs,
    admittedSpecialists: m716Exp.admittedSpecialists,
    discardedVariants: discarded,
    bestFreeSkipPriors: m716Exp.bestFreeSkipPriors,
    losoValidation: m716Exp.losoValidation,
    extraBilledArchiveCostMs: 0,
  };
}
