/**
 * M726 Verified Experience Store — Posterior No-Probe Model + Multi-Job Sequential Monitor Config (CPU_LIVE):
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "./m686-hash";
import type { BaselineArmId } from "./m686-protocol";
import type { M720PrebuiltArtifactEntry, M720PrebuiltArtifactManifest } from "./m720-experience-store";
import type { M721ClassPrior } from "./m721-experience-store";
import type { M724QuietProbeConfig } from "./m724-experience-store";
import type { M725BuildCandidateEval, M725BuildCandidateKey, M725PosteriorModel, M725TrainingShapeRow } from "./m725-experience-store";
import { M726_EXPERIENCE_RECEIPT_REL_PATH } from "./m726-protocol";

export type M726BuildCandidateKey = M725BuildCandidateKey;
export type M726BuildCandidateEval = M725BuildCandidateEval;
export type M726PosteriorModel = M725PosteriorModel;
export type M726TrainingShapeRow = M725TrainingShapeRow;

export interface M726MonitorConfig {
  /** Posterior routing thresholds (unchanged from M725's 16/16 LOSO posterior gate) */
  readonly directDeployMinProbBeatFree: number;
  readonly directDeployMinProbBeatPayback: number;
  readonly directDeployMinZOverGuard: number;
  readonly preProbeSkipMaxProb: number;
  readonly minPredictiveSdPct: number;

  /** Pre-registered Multi-Job Sequential Monitor (SPRT + consistency + outlier clipping, maxK=4 pairs) */
  readonly maxPairs: number;
  readonly clipMinPct: number;
  readonly clipMaxPct: number;
  readonly sprtMu1Pct: number;
  readonly sprtMu0Pct: number;
  readonly sprtSigmaPct: number;
  readonly cycle1PassMinLlr: number;
  readonly cycle1PassMinPairGainPct: number;
  readonly cycle1AbortMaxLlr: number;
  readonly cycle1AbortMaxPairGainPct: number;
  readonly cycle2PassMinLlr: number;
  readonly cycle2PassMinMedianPct: number;
  readonly cycle2PassMinPosPairs: number;
  readonly cycle2PosPairThresholdPct: number;
}

export const M726_DEFAULT_MONITOR_CONFIG: M726MonitorConfig = {
  directDeployMinProbBeatFree: 0.985,
  directDeployMinProbBeatPayback: 0.90,
  directDeployMinZOverGuard: 1.5,
  preProbeSkipMaxProb: 0.25,
  minPredictiveSdPct: 3.5,

  // 2 counterbalanced cycles (maxPairs=4: [CF, FC] then [CF, FC])
  // Guarantees <= 4 reference free jobs so M725 null realized regression <= 4.0% <= 5.0%.
  maxPairs: 4,
  clipMinPct: -35.0,
  clipMaxPct: 30.0,
  sprtMu1Pct: 12.0,
  sprtMu0Pct: 0.0,
  sprtSigmaPct: 6.0,
  // Cycle 1 (k=2) [one disclosed pre-registered change]: pass if S2 >= 2.5 (clipped mean >= +9.75%) AND min(g0,g1) >= -2.0% (accounts for ~10-15% slot-1 cold penalty while blocking slower/outlier pairs)
  cycle1PassMinLlr: 2.5,
  cycle1PassMinPairGainPct: -2.0,
  // Cycle 1 (k=2): abort if S2 <= -3.0 (clipped mean <= +1.5%) OR max(g0, g1) <= +1.0%
  cycle1AbortMaxLlr: -3.0,
  cycle1AbortMaxPairGainPct: 1.0,
  // Cycle 2 (k=4): pass if S4 >= 0.5 (clipped mean >= +6.375%) AND median >= +5.0% AND >= 3 of 4 pairs >= +2.0%
  cycle2PassMinLlr: 0.5,
  cycle2PassMinMedianPct: 5.0,
  cycle2PassMinPosPairs: 3,
  cycle2PosPairThresholdPct: 2.0,
};

export type M726KernelTestType =
  | "POSITIVE_SPECIALIST"
  | "ADVERSARIAL_MODEST_SLOWER"
  | "ADVERSARIAL_LARGE_SLOWER"
  | "ADVERSARIAL_NULL_BEST_FREE";

export type M726MonitorVerdict =
  | "MONITOR_PASS_CYCLE1"
  | "MONITOR_PASS_CYCLE2"
  | "MONITOR_ABORT_CYCLE1"
  | "MONITOR_ABORT_CYCLE2"
  | "MONITOR_ABORT_ANSWER";

export interface M726AdversarialMonitorRow {
  readonly seed: number;
  readonly workloadId: string;
  readonly regime: "medium_gemm";
  readonly bestFreeArm: BaselineArmId;
  readonly kernelType: M726KernelTestType;
  readonly truePairedDeltaPct: number;
  readonly monitorVerdict: M726MonitorVerdict;
  readonly deployed: boolean;
  readonly fallbackAtJob: number | null;
  readonly monitorJobsCand: number;
  readonly monitorJobsFree: number;
  readonly billedMonitorCoreMs: number;
  readonly pairGainsPct: readonly number[];
  readonly cycle1MeanClippedPct: number;
  readonly cycle1MinClippedPct: number;
  readonly cycle1Llr: number;
  readonly finalLlr: number;
  readonly finalMedianClippedPct: number;
  /** Primary pre-registered M725 realized 100-job regression formula (used for the <=5% safety gate) */
  readonly m725Realized100RegressionPct: number;
  /** Alternative candidate-only realized 100-job regression view reported alongside */
  readonly candOnlyRealized100RegressionPct: number;
}

export interface M726AdversarialMonitorSummary {
  readonly positiveTotal: number;
  readonly positivePassCycle1: number;
  readonly positivePassCycle2: number;
  readonly positiveFalseFallbacks: number;
  readonly positiveFalseFallbackRate: number;
  readonly positiveMeanMonitorMs: number;
  readonly adversarialModestSlowerTotal: number;
  readonly adversarialModestSlowerCaught: number;
  readonly adversarialModestSlowerWorstM725RegPct: number;
  readonly adversarialLargeSlowerTotal: number;
  readonly adversarialLargeSlowerCaught: number;
  readonly adversarialLargeSlowerWorstM725RegPct: number;
  readonly adversarialSlowerTotal: number;
  readonly adversarialSlowerCaught: number;
  readonly adversarialSlowerWorstM725RegPct: number;
  readonly adversarialSlowerWorstCandOnlyRegPct: number;
  readonly adversarialNullTotal: number;
  readonly adversarialNullCaught: number;
  readonly adversarialNullWorstM725RegPct: number;
  readonly adversarialNullWorstCandOnlyRegPct: number;
  readonly overallWorstAdversarialM725RegPct: number;
  readonly safetyGatePassedLe5Pct: boolean;
  readonly rows: readonly M726AdversarialMonitorRow[];
}

export interface M726VerifiedExperienceReceipt {
  readonly milestone: "M726";
  readonly kind: "M726_VERIFIED_EXPERIENCE";
  readonly createdAtUtc: string;
  readonly trainingSeeds: readonly number[];
  readonly reusedM720ExperienceReceiptSha256: string;
  readonly reusedM721ExperienceReceiptSha256: string;
  readonly reusedM723ExperienceReceiptSha256: string;
  readonly reusedM724ExperienceReceiptSha256: string;
  readonly buildCandidateEvaluations: readonly M726BuildCandidateEval[];
  readonly selectedBuildKey: M726BuildCandidateKey;
  readonly selectedMediumGemmArtifact: M720PrebuiltArtifactEntry;
  readonly prebuiltManifest: M720PrebuiltArtifactManifest;
  readonly posteriorModel: M726PosteriorModel;
  readonly monitorConfig: M726MonitorConfig;
  readonly fallbackProbeConfig: M724QuietProbeConfig;
  readonly classPriors: Record<string, M721ClassPrior>;
  readonly adversarialMonitorValidation: M726AdversarialMonitorSummary;
  readonly trainingShapeRows: readonly M726TrainingShapeRow[];
  readonly receiptSha256: string;
}

export function loadM726VerifiedExperience(rootDir = process.cwd()): M726VerifiedExperienceReceipt {
  const full = path.join(rootDir, M726_EXPERIENCE_RECEIPT_REL_PATH);
  assert.ok(existsSync(full), "Missing M726 verified experience receipt: " + full);
  const raw = JSON.parse(readFileSync(full, "utf8")) as M726VerifiedExperienceReceipt;
  const { receiptSha256, ...body } = raw;
  assert.equal(sha256Canonical(body), receiptSha256, "M726 experience receipt SHA-256 mismatch");
  return raw;
}
