/**
 * M721 Experience Store:
 *  - Reuses M720's verified prebuilt specialist binaries (verified by SHA-256).
 *  - Stores class priors learned ONLY from training seeds 72100101..72100108 + pre-M720 sealed receipts
 *    (M718 sealed held-out & repeat, M719 replication seeds 1 & 2).
 *  - Stores the training-selected robust probe + empirical-Bayes deploy config and full 8-fold LOSO
 *    validation (positive workloads + real CPU_LIVE adversarial null & regression workloads + shifted regressions).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "./m686-hash";
import type {
  M720BestFreeSkipPrior,
  M720PrebuiltArtifactManifest,
  M720Regime,
  M720SpecialistClass,
} from "./m720-experience-store";
import { M721_EXPERIENCE_RECEIPT_REL_PATH } from "./m721-protocol";

export type M721Regime = M720Regime;
export type M721SpecialistClass = M720SpecialistClass;

export interface M721ClassPrior {
  readonly regime: M721Regime;
  readonly specialistClass: M721SpecialistClass;
  readonly priorMeanPct: number;
  readonly priorMedianPct: number;
  readonly priorSdPct: number;
  readonly rawSdPct: number;
  readonly trainingSamples: number;
  readonly priorSealedSamples: number;
  readonly totalSamples: number;
  readonly minSamplePct: number;
  readonly maxSamplePct: number;
}

export interface M721ProbeDecisionConfig {
  readonly baseProbePairs: number;
  readonly retryProbePairs: number;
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

export interface M721LosoCandidateEval {
  readonly candidateLabel: string;
  readonly config: M721ProbeDecisionConfig;
  readonly positiveWorkloads: number;
  readonly positiveFalseFallbacks: number;
  readonly positiveFalseFallbackRatePct: number;
  readonly positiveRetriesTriggered: number;
  readonly avgExtraProbeMs: number;
  readonly avgExtraProbePctOfBuild: number;
  readonly adversarialNullWorkloads: number;
  readonly adversarialNullFalseDeploys: number;
  readonly adversarialNullFalseDeployRatePct: number;
  readonly adversarialSlowerWorkloads: number;
  readonly adversarialSlowerFalseDeploys: number;
  readonly adversarialSlowerFalseDeployRatePct: number;
  readonly adversarialWorstRegressionPct: number;
  readonly shiftedMinus4FalseDeployRatePct: number;
  readonly shiftedMinus8FalseDeployRatePct: number;
  readonly m720PositiveFalseFallbacks: number;
  readonly m720PositiveFalseFallbackRatePct: number;
  readonly m720AdversarialNullFalseDeploys: number;
  readonly m720AdversarialSlowerFalseDeploys: number;
  readonly score: number;
  readonly selected: boolean;
}

export interface M721TrainingWorkloadSummary {
  readonly seed: number;
  readonly workloadId: string;
  readonly regime: M721Regime;
  readonly specialistClass: M721SpecialistClass;
  readonly bestFreeArm: string;
  readonly aaNoiseFloorPct: number;
  readonly trueSpeedupPct: number;
  readonly meanPairCostMs: number;
  readonly m720Deployed: boolean;
  readonly m721Deployed: boolean;
  readonly m721Retried: boolean;
  readonly m721ExtraProbeMs: number;
  readonly advNullM721Deployed: boolean;
  readonly advSlowerM721Deployed: boolean;
  readonly advSlowerTrueDeltaPct: number;
}

export interface M721ExperienceReceipt {
  readonly milestone: "M721";
  readonly kind: "m721_robust_probe_eb_experience";
  readonly createdAtUtc: string;
  readonly trainingSeeds: readonly number[];
  readonly priorSealedReceiptRelPaths: readonly string[];
  readonly priorSealedReceiptSha256s: Record<string, string>;
  readonly reusedM720ExperienceReceiptSha256: string;
  readonly prebuiltManifest: M720PrebuiltArtifactManifest;
  readonly preProbePriors: Record<M721Regime, M720BestFreeSkipPrior>;
  readonly preProbeRoutingCoreMs: number;
  readonly classPriors: Record<M721Regime, M721ClassPrior>;
  readonly selectedConfig: M721ProbeDecisionConfig;
  readonly losoCandidates: readonly M721LosoCandidateEval[];
  readonly trainingWorkloads: readonly M721TrainingWorkloadSummary[];
  readonly receiptSha256: string;
}

export function loadM721VerifiedExperience(rootDir = process.cwd()): M721ExperienceReceipt {
  const full = path.join(rootDir, M721_EXPERIENCE_RECEIPT_REL_PATH);
  const raw = JSON.parse(readFileSync(full, "utf8")) as M721ExperienceReceipt;
  const { receiptSha256, ...body } = raw as unknown as Record<string, unknown>;
  assert.equal(sha256Canonical(body), receiptSha256, "M721 experience receipt SHA-256 mismatch");
  return raw;
}
