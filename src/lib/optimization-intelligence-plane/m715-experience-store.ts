/**
 * M715 Verified-Experience Store & Pre-Probe Skip Prior Model (CPU_LIVE):
 *  - Retains all M699..M714 verified sealed receipts (SHA-256 checked, 0ms extra billed cost)
 *  - Stores M715 gemm-specialist training evaluations on seeds 71500101..71500108, including EVERY discarded variant
 *  - Stores per-regime linear feature models for the pre-probe skip prior (learned strictly from training + prior sealed experience)
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "./m686-hash";
import { loadM714VerifiedExperience } from "./m714-experience-store";
import { M715_EXPERIENCE_RECEIPT_REL_PATH, M715_PRIOR_EXPERIENCE_RECEIPTS } from "./m715-protocol";

export interface M715VariantEvaluation {
  readonly variantId: string;
  readonly regime: "small_gemm" | "medium_gemm";
  readonly leverDescription: string;
  readonly meanCoreMs: number;
  readonly meanBestFreeCoreMs: number;
  readonly meanGainPct: number;
  readonly minGainPct: number;
  readonly bitExactAll: boolean;
  readonly status: "ADMITTED" | "DISCARDED";
  readonly reason: string;
}

export interface M715RegimeLinearPrior {
  readonly regime: "small_gemm" | "medium_gemm" | "small_fused" | "medium_fused";
  readonly sampleCount: number;
  readonly freeInterceptMs: number;
  readonly freeSlopeMsPerGflop: number;
  readonly shiyanInterceptMs: number;
  readonly shiyanSlopeMsPerGflop: number;
  readonly empiricalMeanGainPct: number;
  readonly empiricalStdGainPct: number;
  readonly empiricalExpectedProbeMs: number;
}

export interface M715ExperienceReceipt {
  readonly milestone: "M715";
  readonly kind: "M715_GEMM_SPECIALIST_AND_SKIP_PRIOR_EXPERIENCE";
  readonly evidenceLabel: "CPU_LIVE";
  readonly measuredAtUtc: string;
  readonly trainingSeeds: readonly number[];
  readonly kernelSourceSha256: string;
  readonly trainCandidatesSourceSha256: string;
  readonly harnessSourceSha256: string;
  readonly fusedParityBitExactWithM711: boolean;
  readonly costs: {
    readonly hostProfileCoreMs: number;
    readonly preProbeRoutingCoreMs: number;
    readonly shiyanKernelCompileAndLinkCoreMs: number;
    readonly totalOneTimeCoreMs: number;
    readonly amortizedOver4WorkloadsCoreMs: number;
  };
  readonly admittedSpecialists: {
    readonly small_gemm: string;
    readonly medium_gemm: string;
    readonly small_fused: "sy_m711_lean_fused_f";
    readonly medium_fused: "sy_m711_lean_fused_f";
  };
  readonly variantEvaluations: readonly M715VariantEvaluation[];
  readonly preProbeSkipPriors: Record<"small_gemm" | "medium_gemm" | "small_fused" | "medium_fused", M715RegimeLinearPrior>;
  readonly revalidatedBitExact: boolean;
  readonly receiptSha256: string;
}

export interface M715VerifiedExperienceSummary {
  readonly sealedReceiptCount: number;
  readonly m714HeldoutSha256: string;
  readonly m715ExperienceSha256: string;
  readonly amortizedExperienceCoreMs: number;
  readonly preProbeRoutingCoreMs: number;
  readonly admittedSpecialists: M715ExperienceReceipt["admittedSpecialists"];
  readonly discardedVariants: readonly string[];
  readonly preProbeSkipPriors: M715ExperienceReceipt["preProbeSkipPriors"];
  readonly extraBilledArchiveCostMs: 0;
}

function verifyJsonReceipt<T extends { receiptSha256: string }>(relPath: string): T {
  const full = path.join(process.cwd(), relPath);
  const raw = JSON.parse(readFileSync(full, "utf8")) as T;
  const { receiptSha256, ...body } = raw;
  if (sha256Canonical(body) !== receiptSha256) {
    throw new Error("M715_EXPERIENCE_SHA_MISMATCH: " + relPath);
  }
  return raw;
}

export function loadM715ExperienceReceipt(): M715ExperienceReceipt {
  return verifyJsonReceipt<M715ExperienceReceipt>(M715_EXPERIENCE_RECEIPT_REL_PATH);
}

export function loadM715VerifiedExperience(): M715VerifiedExperienceSummary {
  const m714Exp = loadM714VerifiedExperience();
  const m714Ho = verifyJsonReceipt<{ receiptSha256: string }>(M715_PRIOR_EXPERIENCE_RECEIPTS.m714HeldoutRelPath);
  const m715Exp = loadM715ExperienceReceipt();
  const discarded = m715Exp.variantEvaluations
    .filter((v) => v.status === "DISCARDED")
    .map((v) => v.regime + ":" + v.variantId);
  return {
    sealedReceiptCount: m714Exp.sealedReceiptCount + 1,
    m714HeldoutSha256: m714Ho.receiptSha256,
    m715ExperienceSha256: m715Exp.receiptSha256,
    amortizedExperienceCoreMs: m715Exp.costs.amortizedOver4WorkloadsCoreMs,
    preProbeRoutingCoreMs: m715Exp.costs.preProbeRoutingCoreMs,
    admittedSpecialists: m715Exp.admittedSpecialists,
    discardedVariants: discarded,
    preProbeSkipPriors: m715Exp.preProbeSkipPriors,
    extraBilledArchiveCostMs: 0,
  };
}
