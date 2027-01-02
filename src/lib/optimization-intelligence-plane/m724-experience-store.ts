/**
 * M724 Experience Store & Schema (CPU_LIVE):
 *  - Persists training-only build-lever comparison, quiet-probe 8-fold LOSO, adversarial null/slower checks,
 *    pre-compile skip LOSO, and selected medium_gemm artifact manifest.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "./m686-hash";
import type {
  M720BestFreeSkipPrior,
  M720PrebuiltArtifactEntry,
  M720PrebuiltArtifactManifest,
} from "./m720-experience-store";
import type { M721ClassPrior, M721Regime } from "./m721-experience-store";
import { M724_EXPERIENCE_RECEIPT_REL_PATH } from "./m724-protocol";

export type M724Regime = M721Regime;

export type M724BuildProfileId =
  | "MIN_O1_PLUS"
  | "MIN_O1_ULTRA"
  | "MIN_O1_PRAGMA"
  | "MIN_OG_FAST"
  | "SO_WRAP_O0";

export interface M724QuietProbeConfig {
  readonly warmupPairs: number;
  readonly baseProbePairs: number;
  readonly retryProbePairs: number;
  readonly waitForQuiet: boolean;
  readonly sharedOutputFile: boolean;
  readonly billAllProbePairs: boolean;
  readonly minValidPairs: number;
  readonly minProbeSePct: number;
  readonly minPriorSdPct: number;
  readonly maxPriorWeight: number;
  readonly posteriorZ: number;
  readonly minPosteriorThresholdPct: number;
  readonly noiseFloorScale: number;
  readonly inconclusiveFloorPct: number;
  readonly negativeVetoPct: number;
  readonly maxNegativeMajorityFrac: number;
}

export interface M724BuildCandidateEval {
  readonly candidateId: string;
  readonly buildProfile: M724BuildProfileId | "M722_O2_LEAN" | "M723_O1_PLUS";
  readonly fullUnamortizedBuildMs: number;
  readonly wrapperOnlyBuildMs: number | null;
  readonly ukernelSoBuildMs: number | null;
  readonly meanPairedDiffMs: number;
  readonly meanPairedDeltaPct: number;
  readonly medianPairedDeltaPct: number;
  readonly meanNet100Ms: number;
  readonly worstPairedDeltaPct: number;
  readonly allBitExact: boolean;
  readonly honestFullBuildEligible: boolean;
  readonly note: string;
}

export interface M724ProbeLosoCandidateSummary {
  readonly label: string;
  readonly config: M724QuietProbeConfig;
  readonly positiveWorkloads: number;
  readonly positiveDeployCount: number;
  readonly positiveDirectDeployCount: number;
  readonly positiveRetryDeployCount: number;
  readonly positiveFalseFallbackCount: number;
  readonly positiveExcludedPairRatePct: number;
  readonly positiveMeanProbeCoreMs: number;
  readonly positiveMeanFullBuildNet100Ms: number;
  readonly adversarialNullWorkloads: number;
  readonly adversarialNullDeployCount: number;
  readonly adversarialSlowerWorkloads: number;
  readonly adversarialSlowerDeployCount: number;
  readonly adversarialWorstRegressionPct: number;
  readonly passedSafetyGate: boolean;
}

export interface M724VerifiedExperienceReceipt {
  readonly milestone: "M724";
  readonly kind: "M724_MEDIUM_GEMM_QUIET_PROBE_EXPERIENCE";
  readonly createdAtUtc: string;
  readonly trainingSeeds: readonly number[];
  readonly priorSealedReceiptRelPaths: readonly string[];
  readonly priorSealedReceiptSha256s: Record<string, string>;
  readonly reusedM720ExperienceReceiptSha256: string;
  readonly reusedM721ExperienceReceiptSha256: string;
  readonly mediumGemmSourceSha256: string;
  readonly buildCandidateEvaluations: readonly M724BuildCandidateEval[];
  readonly selectedMediumGemmArtifact: M720PrebuiltArtifactEntry;
  readonly prebuiltManifest: M720PrebuiltArtifactManifest;
  readonly preProbePriors: Record<M724Regime, M720BestFreeSkipPrior>;
  readonly preCompileSkipLoso: {
    readonly totalWorkloads: number;
    readonly skippedCount: number;
    readonly trueSkips: number;
    readonly falseSkips: number;
    readonly falseSkipRatePct: number;
    readonly routingOverheadCoreMs: number;
  };
  readonly preProbeRoutingCoreMs: number;
  readonly classPriors: Record<M724Regime, M721ClassPrior>;
  readonly selectedProbeConfig: M724QuietProbeConfig;
  readonly probeLosoCandidates: readonly M724ProbeLosoCandidateSummary[];
  readonly receiptSha256: string;
}

export function loadM724VerifiedExperience(
  rootDir = process.cwd(),
  relPath = M724_EXPERIENCE_RECEIPT_REL_PATH,
): M724VerifiedExperienceReceipt {
  const full = path.join(rootDir, relPath);
  assert.ok(existsSync(full), "Missing M724 experience receipt: " + relPath);
  const raw = JSON.parse(readFileSync(full, "utf8")) as M724VerifiedExperienceReceipt;
  const { receiptSha256, ...body } = raw;
  assert.equal(sha256Canonical(body), receiptSha256, "M724 experience receipt SHA-256 mismatch");
  return raw;
}
