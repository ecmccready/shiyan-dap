/**
 * M723 Medium-GEMM Specialist Experience Store:
 *  - Kernel discovery across MR/NR/KC, k-unroll, L1 B-packing, vector width (AVX-512 vs AVX2),
 *    and <100ms compile profiles on training seeds 72300101..72300108, validated with 8-fold LOSO.
 *  - M722's O2_LEAN binary (sy_m720_gemm_mr6_nv23_lean) benchmarked on the exact same training workloads.
 *  - Zero-build pre-compile skip prior for medium_gemm with 8-fold LOSO false-skip reporting.
 *  - Other 3 classes (small_gemm, small_fused, medium_fused) remain unchanged from frozen M722.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "./m686-hash";
import type {
  M720BestFreeSkipPrior,
  M720PrebuiltArtifactEntry,
  M720PrebuiltArtifactManifest,
  M720Regime,
  M720SpecialistClass,
} from "./m720-experience-store";
import type { M721ClassPrior, M721ProbeDecisionConfig } from "./m721-experience-store";
import { M723_EXPERIENCE_RECEIPT_REL_PATH } from "./m723-protocol";

export type M723Regime = M720Regime;
export type M723SpecialistClass = M720SpecialistClass;
export type M723CompileProfileId = "OG_LEAN" | "O1_FAST" | "O1_PLUS" | "O1_IV" | "O2_TRIM" | "O2_KEEP_IV" | "O2_LEAN";

export interface M723MediumGemmVariantEval {
  readonly variantId: string;
  readonly variantMacro: string;
  readonly sourceKind: "M722_REF" | "M723_STANDALONE";
  readonly blocking: string;
  readonly packB: boolean;
  readonly vecWidth: "avx512_512" | "avx2_256";
  readonly kUnroll: number;
  readonly compileProfile: M723CompileProfileId;
  readonly compileFlags: readonly string[];
  readonly buildMs: number;
  readonly binaryBytes: number;
  readonly trainingSamples: number;
  readonly bitExactAll: boolean;
  readonly perWorkloadDeltaPct: readonly number[];
  readonly perWorkloadDiffMs: readonly number[];
  readonly meanDeltaPctVsBestFree: number;
  readonly meanPairedDiffMs: number;
  readonly fullBuildAwareScore100Ms: number;
  readonly buildReductionVsM722Ms: number;
  readonly runtimeImpactVsM722Pp: number;
  readonly admitted: boolean;
  readonly reason: string;
}

export interface M723KernelDiscoveryLosoSummary {
  readonly folds: number;
  readonly foldWinners: readonly {
    readonly heldOutSeed: number;
    readonly selectedCandidateKey: string;
    readonly heldOutDeltaPct: number;
    readonly heldOutNet100Ms: number;
    readonly m722RefHeldOutDeltaPct: number;
    readonly m722RefHeldOutNet100Ms: number;
  }[];
  readonly meanLosoDeltaPct: number;
  readonly meanLosoNet100Ms: number;
  readonly m722RefMeanDeltaPct: number;
  readonly m722RefMeanNet100Ms: number;
  readonly losoNetGainVsM722Ms: number;
}

export interface M723PreCompileSkipLosoSummary {
  readonly totalWorkloads: number;
  readonly skippedCount: number;
  readonly trueSkips: number;
  readonly falseSkips: number;
  readonly falseSkipRatePct: number;
  readonly routingOverheadCoreMs: number;
}

export interface M723ProbeDecisionConfig extends M721ProbeDecisionConfig {
  readonly initialNegativeVetoPct: number;
  readonly allowRetryOnInitialNegative: boolean;
}

export interface M723LosoCandidateEval {
  readonly candidateLabel: string;
  readonly config: M723ProbeDecisionConfig;
  readonly mediumGemmPositiveWorkloads: number;
  readonly mediumGemmFalseFallbacks: number;
  readonly positiveRetriesTriggered: number;
  readonly avgExtraProbeMs: number;
  readonly adversarialNullWorkloads: number;
  readonly adversarialNullFalseDeploys: number;
  readonly adversarialSlowerWorkloads: number;
  readonly adversarialSlowerFalseDeploys: number;
  readonly adversarialWorstRegressionPct: number;
  readonly m722MediumGemmFalseFallbacks: number;
  readonly eligible: boolean;
  readonly selected: boolean;
  readonly reason: string;
}

export interface M723ExperienceReceipt {
  readonly milestone: "M723";
  readonly kind: "M723_EXPERIENCE_RECEIPT";
  readonly createdAtUtc: string;
  readonly trainingSeeds: readonly number[];
  readonly priorSealedReceiptRelPaths: readonly string[];
  readonly priorSealedReceiptSha256s: Record<string, string>;
  readonly reusedM720ExperienceReceiptSha256: string;
  readonly reusedM721ExperienceReceiptSha256: string;
  readonly mediumGemmSourceSha256: string;
  readonly m722MediumGemmReference: {
    readonly variantId: string;
    readonly compileProfile: string;
    readonly manifestBuildMs: number;
    readonly liveCompileBuildMs: number;
    readonly trainingMeanDeltaPct: number;
    readonly trainingNet100Ms: number;
  };
  readonly mediumGemmVariantEvaluations: readonly M723MediumGemmVariantEval[];
  readonly kernelDiscoveryLoso: M723KernelDiscoveryLosoSummary;
  readonly selectedMediumGemmArtifact: M720PrebuiltArtifactEntry;
  readonly prebuiltManifest: M720PrebuiltArtifactManifest;
  readonly preProbePriors: Record<M723Regime, M720BestFreeSkipPrior>;
  readonly preCompileSkipLoso: M723PreCompileSkipLosoSummary;
  readonly preProbeRoutingCoreMs: number;
  readonly classPriors: Record<M723Regime, M721ClassPrior>;
  readonly selectedConfig: M723ProbeDecisionConfig;
  readonly losoCandidates: readonly M723LosoCandidateEval[];
  readonly receiptSha256: string;
}

export function loadM723VerifiedExperience(rootDir = process.cwd()): M723ExperienceReceipt {
  const fullPath = path.join(rootDir, M723_EXPERIENCE_RECEIPT_REL_PATH);
  const raw = JSON.parse(readFileSync(fullPath, "utf8")) as M723ExperienceReceipt;
  assert.equal(raw.milestone, "M723");
  assert.equal(raw.kind, "M723_EXPERIENCE_RECEIPT");
  const { receiptSha256, ...body } = raw;
  assert.equal(sha256Canonical(body), receiptSha256, "M723 experience receipt SHA-256 mismatch");
  return raw;
}
