/**
 * M717 Verified Experience Store & Prebuilt Specialist Artifact Manifest (CPU_LIVE).
 *  - Built strictly on M717_TRAINING_SEEDS (71700101..71700108).
 *  - Records admitted specialist per class, all discarded variants, prebuilt binary SHA-256 & buildMs,
 *    host CPU profile, pre-registered amortization rule, and optional skip-prior LOSO validation.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "./m686-hash";
import type {
  M716BestFreeSkipPrior,
  M716Regime,
  M716SkipPriorLosoValidation,
  M716SpecialistClass,
  M716VariantEvaluation,
} from "./m716-experience-store";
import { M717_EXPERIENCE_RECEIPT_REL_PATH, M717_PREBUILT_BILLING } from "./m717-protocol";

export type {
  M716BestFreeSkipPrior as M717BestFreeSkipPrior,
  M716Regime as M717Regime,
  M716SkipPriorLosoValidation as M717SkipPriorLosoValidation,
  M716SpecialistClass as M717SpecialistClass,
  M716VariantEvaluation as M717VariantEvaluation,
};

export interface M717HostCpuProfile {
  readonly arch: string;
  readonly platform: string;
  readonly cpuModel: string;
  readonly avx512f: boolean;
  readonly avx2: boolean;
  readonly fma: boolean;
}

export interface M717PrebuiltArtifactEntry {
  readonly specialistClass: M716SpecialistClass;
  readonly variantId: string;
  readonly variantMacro?: string;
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

export interface M717PrebuiltArtifactManifest {
  readonly builtAtUtc: string;
  readonly hostCpuProfile: M717HostCpuProfile;
  readonly amortizationWorkloadsPerClass: number;
  readonly totalBuildMs: number;
  readonly billingJustification: string;
  readonly byClass: Record<M716SpecialistClass, M717PrebuiltArtifactEntry>;
}

export interface M717ExperienceReceipt {
  readonly milestone: "M717";
  readonly kind: "M717_PREBUILT_SPECIALIST_EXPERIENCE";
  readonly builtAtUtc: string;
  readonly trainingSeeds: readonly number[];
  readonly priorSealedHeldoutSources: readonly string[];
  readonly hostCpuProfile: M717HostCpuProfile;
  readonly fusedSourceSha256: string;
  readonly gemmVariantsSourceSha256: string;
  readonly fusedByteParityVerified: boolean;
  readonly fusedParitySamples: readonly {
    readonly workloadId: string;
    readonly m711Checksum: number;
    readonly m717Checksum: number;
    readonly exactMatch: boolean;
  }[];
  readonly admittedSpecialists: {
    readonly small_gemm: { readonly variantId: string; readonly variantMacro: string };
    readonly medium_gemm: { readonly variantId: string; readonly variantMacro: string };
    readonly small_fused: { readonly variantId: string };
    readonly medium_fused: { readonly variantId: string };
  };
  readonly variantEvaluations: readonly M716VariantEvaluation[];
  readonly discardedVariants: readonly M716VariantEvaluation[];
  readonly prebuiltManifest: M717PrebuiltArtifactManifest;
  readonly bestFreeSkipPriors: Record<M716Regime, M716BestFreeSkipPrior>;
  readonly losoValidation: M716SkipPriorLosoValidation;
  readonly preProbeRoutingCoreMs: number;
  readonly extraBilledArchiveCostMs: 0;
  readonly receiptSha256: string;
}

export function loadM717VerifiedExperience(rootDir: string = process.cwd()): M717ExperienceReceipt {
  const fullPath = path.join(rootDir, M717_EXPERIENCE_RECEIPT_REL_PATH);
  if (!existsSync(fullPath)) {
    throw new Error("Missing M717 experience receipt: " + fullPath + " (run scripts/build-m717-experience.ts)");
  }
  const raw = JSON.parse(readFileSync(fullPath, "utf8")) as M717ExperienceReceipt;
  const { receiptSha256, ...body } = raw;
  const computed = sha256Canonical(body);
  if (computed !== receiptSha256) {
    throw new Error("M717_EXPERIENCE_SHA_MISMATCH: expected " + receiptSha256 + " got " + computed);
  }
  if (raw.prebuiltManifest.amortizationWorkloadsPerClass !== M717_PREBUILT_BILLING.amortizationWorkloadsPerClass) {
    throw new Error("M717_AMORTIZATION_MISMATCH: manifest denominator does not match frozen protocol");
  }
  return raw;
}
