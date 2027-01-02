/**
 * M725 Verified Experience Store (CPU_LIVE):
 *  - Holds selected medium_gemm artifact (from M723/M724 candidates with live billed compile time),
 *    learned posterior model (16-shape training + LOSO), and billed canary safety configuration.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "./m686-hash";
import type { BaselineArmId } from "./m686-protocol";
import type { M720PrebuiltArtifactEntry, M720PrebuiltArtifactManifest } from "./m720-experience-store";
import type { M721ClassPrior } from "./m721-experience-store";
import type { M724QuietProbeConfig } from "./m724-experience-store";
import { M725_EXPERIENCE_RECEIPT_REL_PATH } from "./m725-protocol";

export type M725BuildCandidateKey = "M723_O1_PLUS" | "M724_MIN_O1_PLUS";

export interface M725BuildCandidateEval {
  readonly key: M725BuildCandidateKey;
  readonly candidateId: string;
  readonly buildProfile: string;
  readonly compileSamplesMs: readonly number[];
  readonly medianCompileMs: number;
  readonly liveBilledBuildMs: number;
  readonly meanPairedDiffMs: number;
  readonly meanPairedDeltaPct: number;
  readonly medianPairedDeltaPct: number;
  readonly worstPairedDeltaPct: number;
  readonly meanFullBuildNet100Ms: number;
  readonly allBitExact: boolean;
}

export interface M725PosteriorModel {
  readonly trainingCount: number;
  readonly standardCount: number;
  readonly edgeCount: number;
  readonly meanGainPct: number;
  readonly medianGainPct: number;
  readonly rawSdPct: number;
  readonly predictiveSdPct: number;
  readonly minGainPct: number;
  readonly maxGainPct: number;
  readonly trueLoserCount: number;
  readonly trueLoserRate: number;
  readonly freeInterceptMs: number;
  readonly freeSlopeMsPerGflop: number;
  readonly gainInterceptPct: number;
  readonly gainSlopeOnFreeRatio: number;
  readonly residualStdPct: number;
  readonly supportBounds: {
    readonly minM: number;
    readonly maxM: number;
    readonly minN: number;
    readonly maxN: number;
    readonly minK: number;
    readonly maxK: number;
  };
  readonly byBestFreeArm: Record<
    string,
    {
      readonly count: number;
      readonly meanGainPct: number;
      readonly stdGainPct: number;
      readonly minGainPct: number;
    }
  >;
  readonly losoSummary: {
    readonly folds: number;
    readonly meanAbsErrorPct: number;
    readonly rmsePct: number;
    readonly directDeployCount: number;
    readonly probePathCount: number;
    readonly preProbeSkipCount: number;
    readonly falseDirectDeployCount: number;
    readonly trueWinnerDirectDeployRate: number;
    readonly meanExpectedFullBuildZ100Ms: number;
    readonly meanEstimatedGuard100Ms: number;
    readonly minExpectedZOverGuardRatio: number;
    readonly meanRealizedFullBuildZ100Ms: number;
  };
}

export interface M725CanaryConfig {
  /** Minimum posterior P(gain > 0) to skip probe and direct-deploy with billed canary */
  readonly directDeployMinProbBeatFree: number;
  /** Minimum posterior P(gain > paybackPct) to skip probe */
  readonly directDeployMinProbBeatPayback: number;
  /** Minimum expected full-build Z100 / estimated guard ratio to direct-deploy */
  readonly directDeployMinZOverGuard: number;
  /** Below this P(gain > 0), skip compile & probe completely */
  readonly preProbeSkipMaxProb: number;
  /** Fast-pass canary: if 1st production job is >= this % faster than measuredBestFreeCoreMs, deploy immediately */
  readonly canaryFastPassGainPct: number;
  /** Instant abort canary: if 1st production job is > this % slower than measuredBestFreeCoreMs, abort immediately (1 job) */
  readonly canaryInstantAbortRegPct: number;
  /** Borderline canary confirm: 1 interleaved pair must show >= this % paired gain to deploy */
  readonly canaryConfirmMinGainPct: number;
  /** Minimum posterior predictive SD floor (%) */
  readonly minPredictiveSdPct: number;
}

export interface M725AdversarialCanaryRow {
  readonly seed: number;
  readonly workloadId: string;
  readonly regime: "medium_gemm";
  readonly adversarialKind: "POSITIVE_SPECIALIST" | "ADVERSARIAL_SLOWER_NAIVE" | "ADVERSARIAL_NULL_BEST_FREE";
  readonly canaryVerdict: "CANARY_PASS_FAST" | "CANARY_PASS_CONFIRM" | "CANARY_ABORT_INSTANT" | "CANARY_ABORT_CONFIRM" | "CANARY_ABORT_ANSWER";
  readonly deployed: boolean;
  readonly canaryJobsCand: number;
  readonly canaryJobsFree: number;
  readonly billedCanaryCoreMs: number;
  readonly truePairedDeltaPct: number;
  readonly realized100ExecRegressionPct: number;
}

export interface M725AdversarialCanarySummary {
  readonly positiveTotal: number;
  readonly positivePassFast: number;
  readonly positivePassConfirm: number;
  readonly positiveFalseAborts: number;
  readonly positiveMeanCanaryMs: number;
  readonly adversarialSlowerTotal: number;
  readonly adversarialSlowerCaught: number;
  readonly adversarialSlowerWorstRealized100RegPct: number;
  readonly adversarialNullTotal: number;
  readonly adversarialNullCaught: number;
  readonly adversarialNullWorstRealized100RegPct: number;
  readonly overallWorstAdversarialRealized100RegPct: number;
  readonly safetyGatePassedLe5Pct: boolean;
  readonly rows: readonly M725AdversarialCanaryRow[];
}

export interface M725TrainingShapeRow {
  readonly seed: number;
  readonly label: string;
  readonly isEdgeShape: boolean;
  readonly dims: { readonly batch: number; readonly m: number; readonly n: number; readonly k: number };
  readonly bestFreeArm: BaselineArmId;
  readonly bestFreeMs: number;
  readonly aaNoisePct: number;
  readonly selectedPairedDiffMs: number;
  readonly selectedPairedDeltaPct: number;
  readonly losoMuHatPct: number;
  readonly losoSigmaHatPct: number;
  readonly losoProbBeatFree: number;
  readonly losoProbBeatPayback: number;
  readonly losoRoute: "DIRECT_DEPLOY_NO_PROBE" | "PROBE_PATH" | "PRE_PROBE_SKIP";
  readonly expectedFullBuildZ100Ms: number;
  readonly estimatedGuard100Ms: number;
}

export interface M725VerifiedExperienceReceipt {
  readonly milestone: "M725";
  readonly kind: "M725_VERIFIED_EXPERIENCE";
  readonly createdAtUtc: string;
  readonly trainingSeeds: readonly number[];
  readonly reusedM720ExperienceReceiptSha256: string;
  readonly reusedM721ExperienceReceiptSha256: string;
  readonly reusedM723ExperienceReceiptSha256: string;
  readonly reusedM724ExperienceReceiptSha256: string;
  readonly buildCandidateEvaluations: readonly M725BuildCandidateEval[];
  readonly selectedBuildKey: M725BuildCandidateKey;
  readonly selectedMediumGemmArtifact: M720PrebuiltArtifactEntry;
  readonly prebuiltManifest: M720PrebuiltArtifactManifest;
  readonly posteriorModel: M725PosteriorModel;
  readonly canaryConfig: M725CanaryConfig;
  readonly fallbackProbeConfig: M724QuietProbeConfig;
  readonly classPriors: Record<string, M721ClassPrior>;
  readonly adversarialCanaryValidation: M725AdversarialCanarySummary;
  readonly trainingShapeRows: readonly M725TrainingShapeRow[];
  readonly receiptSha256: string;
}

export function loadM725VerifiedExperience(rootDir = process.cwd()): M725VerifiedExperienceReceipt {
  const full = path.join(rootDir, M725_EXPERIENCE_RECEIPT_REL_PATH);
  assert.ok(existsSync(full), "Missing M725 verified experience receipt: " + full);
  const raw = JSON.parse(readFileSync(full, "utf8")) as M725VerifiedExperienceReceipt;
  const { receiptSha256, ...body } = raw;
  assert.equal(sha256Canonical(body), receiptSha256, "M725 experience receipt SHA-256 mismatch");
  return raw;
}
