/**
 * M720 Prebuilt Specialist Artifact Manifest & Training Experience Store (CPU_LIVE).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import type { BaselineArmId } from "./m686-protocol";
import type { M717HostCpuProfile } from "./m717-experience-store";
import { M720_EXPERIENCE_RECEIPT_REL_PATH } from "./m720-protocol";

export type M720Regime = "small_gemm" | "medium_gemm" | "small_fused" | "medium_fused";
export type M720SpecialistClass = "small_gemm" | "medium_gemm" | "fused";
export type M720CompileProfileId = "OG_LEAN" | "O1_FAST" | "O1_LEAN" | "O2_TRIM" | "O2_LEAN";

/** Shape actually written by scripts/build-m720-experience.ts and read by the M720 decision core. */
export interface M720BestFreeArmStats {
  readonly count: number;
  readonly meanGainPct: number;
  readonly stdGainPct: number;
  readonly minGainPct: number;
  readonly maxGainPct: number;
}
export interface M720BestFreeSkipPrior {
  readonly regime: M720Regime;
  readonly trainingSamples: number;
  readonly freeInterceptMs: number;
  readonly freeSlopeMsPerGflop: number;
  readonly gainInterceptPct: number;
  readonly gainSlopeOnFreeRatio: number;
  readonly residualStdPct: number;
  readonly byBestFreeArm: Partial<Record<BaselineArmId, M720BestFreeArmStats>>;
}

export interface M720VariantBuildEvaluation {
  readonly regime: M720Regime;
  readonly specialistClass: M720SpecialistClass;
  readonly variantId: string;
  readonly variantMacro?: string;
  readonly compileProfile: M720CompileProfileId;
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

export interface M720PrebuiltArtifactEntry {
  readonly specialistClass: M720SpecialistClass;
  readonly variantId: string;
  readonly variantMacro?: string;
  readonly compileProfile: M720CompileProfileId;
  readonly compileFlags: readonly string[];
  readonly binaryRelPath: string;
  readonly binarySha256: string;
  readonly binaryBytes: number;
  readonly sourceRelPath: string;
  readonly sourceSha256: string;
  readonly buildMs: number;
  readonly amortizedBuildMs: number;
  readonly amortizationWorkloadsPerClass: number;
}

export interface M720PrebuiltArtifactManifest {
  readonly hostCpuProfile: M717HostCpuProfile;
  readonly amortizationWorkloadsPerClass: number;
  readonly byClass: Record<M720SpecialistClass, M720PrebuiltArtifactEntry>;
  readonly totalBuildMs: number;
  readonly m718ReferenceTotalBuildMs: number;
  readonly buildReductionVsM718Ms: number;
  readonly buildReductionVsM718Pct: number;
  readonly manifestSha256: string;
}

export interface M720GemmFallbackLosoSummary {
  readonly regime: "small_gemm" | "medium_gemm";
  readonly totalSamples: number;
  readonly positiveAdvantageCount: number;
  readonly m718DeployedCount: number;
  readonly m718FalseFallbackCount: number;
  readonly m718FalseDeployCount: number;
  readonly m718MeanFullBuildNet100Ms: number;
  readonly m720DeployedCount: number;
  readonly m720FalseFallbackCount: number;
  readonly m720FalseDeployCount: number;
  readonly m720MeanFullBuildNet100Ms: number;
  readonly m720ClearNoAdvantageSkippedCount: number;
}

export interface M720ExperienceReceipt {
  readonly milestone: "M720";
  readonly kind: "M720_FULL_BUILD_SPECIALIST_EXPERIENCE";
  readonly builtAtUtc: string;
  readonly trainingSeeds: readonly number[];
  readonly hostCpuProfile: M717HostCpuProfile;
  readonly fusedSourceSha256: string;
  readonly gemmVariantsSourceSha256: string;
  readonly fusedOracleVerified: boolean;
  readonly variantEvaluations: readonly M720VariantBuildEvaluation[];
  readonly admittedSpecialists: Record<
    M720SpecialistClass,
    {
      readonly variantId: string;
      readonly variantMacro?: string;
      readonly compileProfile: M720CompileProfileId;
      readonly buildMs: number;
      readonly meanDeltaPctVsBestFree: number;
      readonly fullBuildAwareScore100Ms: number;
    }
  >;
  readonly prebuiltManifest: M720PrebuiltArtifactManifest;
  readonly priors: Record<M720Regime, M720BestFreeSkipPrior>;
  readonly gemmFallbackLoso: readonly M720GemmFallbackLosoSummary[];
  readonly preProbeRoutingCoreMs: number;
  readonly receiptSha256: string;
}

export function loadM720VerifiedExperience(rootDir = process.cwd()): M720ExperienceReceipt {
  const fullPath = path.join(rootDir, M720_EXPERIENCE_RECEIPT_REL_PATH);
  return JSON.parse(readFileSync(fullPath, "utf8")) as M720ExperienceReceipt;
}
