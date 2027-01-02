/**
 * M718 Verified Experience Store & Reduced-Build-Cost Prebuilt Artifact Manifest (CPU_LIVE).
 *  - Built strictly on M718_TRAINING_SEEDS (71800101..71800108).
 *  - Four lean single-kernel specialist classes: small_gemm, medium_gemm, small_fused, medium_fused.
 *  - Records compiler flag profile selection (-O1_LEAN vs -O2_LEAN) per class on training,
 *    LOSO validation comparing M717's over-eager LCB skip vs M718's clear-no-advantage + cheap-probe policy.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "./m686-hash";
import type { M716BestFreeSkipPrior, M716Regime } from "./m716-experience-store";
import type { M717HostCpuProfile } from "./m717-experience-store";
import { M718_EXPERIENCE_RECEIPT_REL_PATH, M718_PREBUILT_BILLING } from "./m718-protocol";

export type M718Regime = M716Regime;
export type M718SpecialistClass = "small_gemm" | "medium_gemm" | "fused";
export type M718CompileProfileId = "O1_LEAN" | "O2_LEAN";
export type M718BestFreeSkipPrior = M716BestFreeSkipPrior;

export interface M718VariantBuildEvaluation {
  readonly regime: M718Regime | "fused";
  readonly specialistClass: M718SpecialistClass;
  readonly variantId: string;
  readonly variantMacro?: string;
  readonly compileProfile: M718CompileProfileId;
  readonly compileFlags: readonly string[];
  readonly buildMs: number;
  readonly binaryBytes: number;
  readonly trainingSamples: number;
  readonly bitExactAll: boolean;
  readonly meanDeltaPctVsBestFree: number;
  readonly meanPairedDiffMs: number;
  readonly fullBuildAwareScore100Ms: number;
  readonly admitted: boolean;
  readonly reason: string;
}

export interface M718PrebuiltArtifactEntry {
  readonly specialistClass: M718SpecialistClass;
  readonly variantId: string;
  readonly variantMacro?: string;
  readonly compileProfile: M718CompileProfileId;
  readonly compileFlags: readonly string[];
  readonly binaryRelPath: string;
  readonly binarySha256: string;
  readonly binaryBytes: number;
  readonly sourceRelPath: string;
  readonly sourceSha256: string;
  readonly buildMs: number;
  readonly amortizedBuildMs: number;
  readonly amortizationWorkloadsPerClass: number;
  readonly hostCpuProfile: M717HostCpuProfile;
}

export interface M718PrebuiltArtifactManifest {
  readonly builtAtUtc: string;
  readonly hostCpuProfile: M717HostCpuProfile;
  readonly amortizationWorkloadsPerClass: number;
  readonly totalBuildMs: number;
  readonly m717ReferenceTotalBuildMs: number;
  readonly buildCostReductionPct: number;
  readonly billingJustification: string;
  readonly byClass: Record<M718SpecialistClass, M718PrebuiltArtifactEntry>;
}

export interface M718SkipProbeLosoSummary {
  readonly folds: number;
  readonly totalGemmSamples: number;
  readonly mediumGemmSamples: number;
  readonly maeGainPct: number;
  readonly biasGainPct: number;
  readonly pearsonR: number;
  readonly m717LcbSkipPolicy: {
    readonly predictedSkips: number;
    readonly mediumGemmSkips: number;
    readonly missedWins: number;
    readonly mediumGemmMissedWins: number;
    readonly correctSkips: number;
  };
  readonly m718ClearNoAdvantagePolicy: {
    readonly predictedSkips: number;
    readonly mediumGemmSkips: number;
    readonly cheapProbesRun: number;
    readonly mediumGemmCheapProbesRun: number;
    readonly missedWins: number;
    readonly mediumGemmMissedWins: number;
    readonly correctSkips: number;
    readonly probeGateCorrectDeploys: number;
    readonly probeGateCorrectFallbacks: number;
  };
}

export interface M718ExperienceReceipt {
  readonly milestone: "M718";
  readonly kind: "M718_PREBUILT_SPECIALIST_EXPERIENCE";
  readonly builtAtUtc: string;
  readonly trainingSeeds: readonly number[];
  readonly hostCpuProfile: M717HostCpuProfile;
  readonly fusedSourceSha256: string;
  readonly gemmVariantsSourceSha256: string;
  readonly fusedOracleVerified: boolean;
  readonly variantEvaluations: readonly M718VariantBuildEvaluation[];
  readonly admittedSpecialists: Record<
    M718SpecialistClass,
    {
      readonly variantId: string;
      readonly variantMacro?: string;
      readonly compileProfile: M718CompileProfileId;
      readonly buildMs: number;
      readonly meanDeltaPctVsBestFree: number;
      readonly fullBuildAwareScore100Ms: number;
    }
  >;
  readonly discardedVariants: readonly string[];
  readonly prebuiltManifest: M718PrebuiltArtifactManifest;
  readonly bestFreeSkipPriors: Record<M718Regime, M718BestFreeSkipPrior>;
  readonly losoValidation: M718SkipProbeLosoSummary;
  readonly preProbeRoutingCoreMs: number;
  readonly extraBilledArchiveCostMs: number;
  readonly receiptSha256: string;
}

export function loadM718VerifiedExperience(rootDir: string = process.cwd()): M718ExperienceReceipt {
  const full = path.join(rootDir, M718_EXPERIENCE_RECEIPT_REL_PATH);
  if (!existsSync(full)) {
    throw new Error("Missing M718 experience receipt: " + M718_EXPERIENCE_RECEIPT_REL_PATH);
  }
  const raw = JSON.parse(readFileSync(full, "utf8")) as M718ExperienceReceipt;
  const { receiptSha256, ...body } = raw;
  const expected = sha256Canonical(body);
  if (expected !== receiptSha256) {
    throw new Error("M718 experience receipt SHA-256 mismatch: expected=" + expected + " got=" + receiptSha256);
  }
  if (raw.prebuiltManifest.amortizationWorkloadsPerClass !== M718_PREBUILT_BILLING.amortizationWorkloadsPerClass) {
    throw new Error("M718 prebuilt amortization denominator mismatch");
  }
  return raw;
}
