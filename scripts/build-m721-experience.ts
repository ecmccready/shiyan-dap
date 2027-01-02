/**
 * M721 Training & 8-Fold LOSO Validation (CPU_LIVE, training seeds 72100101..72100108 ONLY):
 *  - Reuses M720's verified prebuilt specialist binaries (verified by SHA-256).
 *  - Combines training seeds 72100101..72100108 with pre-M720 sealed receipts (M718 + M719)
 *    to learn per-regime class priors (never touches M720 dev/held-out or any M721 dev/held-out).
 *  - Measures 12 symmetric paired probes per training workload for:
 *      (1) Positive (real M720 specialist vs shared best-free)
 *      (2) Adversarial Null (shared best-free vs itself, 0% true advantage)
 *      (3) Adversarial Slower (DEFAULTS naive binary vs shared best-free, real regression)
 *    plus noise-exact shifted -4% and -8% mild regression adversarial checks.
 *  - Runs 8-fold LOSO CV comparing M720's gate vs M721 robust probe + empirical-Bayes configs,
 *    selects the best config, and writes m721-experience-receipt.json.
 */
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { median } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { deriveWorkloads, searchSeedsFor } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import {
  measureM711Aa,
  runM711BaselineArm,
  type M711PairedSearchSample,
} from "../src/lib/optimization-intelligence-plane/m711-engine";
import { ensureM711Binaries, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { m712RegimeFor } from "../src/lib/optimization-intelligence-plane/m712-archive";
import {
  evaluateM714PaybackController,
  runM714SymmetricPairedSearchProbe,
} from "../src/lib/optimization-intelligence-plane/m714-decision-core";
import { evaluateM720GemmProbeGate, hodgesLehmannPoint } from "../src/lib/optimization-intelligence-plane/m720-decision-core";
import { loadM720VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m720-experience-store";
import {
  loadAndVerifyM720PrebuiltArtifact,
  m720CandidateSpec,
  m720SpecialistClassFor,
} from "../src/lib/optimization-intelligence-plane/m720-levers";
import {
  evaluateM721EmpiricalBayesProbeGate,
  verifyM721ReusedCalibration,
} from "../src/lib/optimization-intelligence-plane/m721-decision-core";
import type {
  M721ClassPrior,
  M721ExperienceReceipt,
  M721LosoCandidateEval,
  M721ProbeDecisionConfig,
  M721Regime,
  M721SpecialistClass,
  M721TrainingWorkloadSummary,
} from "../src/lib/optimization-intelligence-plane/m721-experience-store";
import {
  M721_EXPERIENCE_RECEIPT_REL_PATH,
  M721_PRIOR_SEALED_RECEIPT_REL_PATHS,
  M721_TRAINING_SEEDS,
} from "../src/lib/optimization-intelligence-plane/m721-protocol";

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;
const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];
const REGIMES: readonly M721Regime[] = ["small_gemm", "medium_gemm", "small_fused", "medium_fused"];
const MAX_PROBE_PAIRS = 10;

interface ProbeRunRec {
  readonly searchCostMs: number;
  readonly sample: M711PairedSearchSample;
}

interface TrainingWorkloadData {
  readonly seed: number;
  readonly workload: MatrixWorkload;
  readonly regime: M721Regime;
  readonly specialistClass: M721SpecialistClass;
  readonly bestFreeArm: BaselineArmId;
  readonly buildMs: number;
  readonly amortizedArtifactMs: number;
  readonly aaNoiseFloorPct: number;
  readonly posProbes: readonly ProbeRunRec[];
  readonly posTrueSpeedupPct: number;
  readonly advNullProbes: readonly ProbeRunRec[];
  readonly advSlowerProbes: readonly ProbeRunRec[];
  readonly advSlowerTrueDeltaPct: number; // positive = regression (slower than bestFree)
}

function loadPriorSealedSpeedups(): {
  byRegime: Record<M721Regime, number[]>;
  sha256s: Record<string, string>;
} {
  const byRegime: Record<M721Regime, number[]> = {
    small_gemm: [],
    medium_gemm: [],
    small_fused: [],
    medium_fused: [],
  };
  const sha256s: Record<string, string> = {};
  for (const rel of M721_PRIOR_SEALED_RECEIPT_REL_PATHS) {
    const full = path.join(process.cwd(), rel);
    const raw = JSON.parse(readFileSync(full, "utf8")) as Record<string, unknown>;
    const expected = raw["receiptSha256"];
    const body = { ...raw };
    delete body["receiptSha256"];
    assert.equal(sha256Canonical(body), expected, "Prior sealed receipt SHA-256 mismatch: " + rel);
    sha256s[rel] = String(expected);

    const results = (raw["results"] as Array<{
      regime?: string;
      action?: string;
      perJobDeltaPct?: number;
    }>) ?? [];
    for (const r of results) {
      const reg = r.regime as M721Regime | undefined;
      if (
        reg &&
        reg in byRegime &&
        r.action !== "SKIP_TO_BEST_FREE" &&
        r.action !== "PRE_PROBE_SKIP" &&
        typeof r.perJobDeltaPct === "number" &&
        r.perJobDeltaPct < 0
      ) {
        // Convert perJobDeltaPct (negative = faster) to positive speedup %
        byRegime[reg].push(r2(-r.perJobDeltaPct));
      }
    }
  }
  return { byRegime, sha256s };
}

function fitClassPriors(
  trainRows: readonly TrainingWorkloadData[],
  priorSealedByRegime: Record<M721Regime, readonly number[]>,
  minPriorSdPct: number,
): Record<M721Regime, M721ClassPrior> {
  const out = {} as Record<M721Regime, M721ClassPrior>;
  for (const reg of REGIMES) {
    const trainVals = trainRows.filter((w) => w.regime === reg).map((w) => w.posTrueSpeedupPct);
    const sealedVals = [...priorSealedByRegime[reg]];
    const all = [...trainVals, ...sealedVals];
    const mean = all.length > 0 ? all.reduce((a, x) => a + x, 0) / all.length : 20;
    const med = all.length > 0 ? median(all) : 20;
    const variance =
      all.length > 1 ? all.reduce((a, x) => a + (x - mean) * (x - mean), 0) / (all.length - 1) : minPriorSdPct * minPriorSdPct;
    const rawSd = Math.sqrt(variance);
    const priorSd = Math.max(minPriorSdPct, rawSd);
    const specialistClass: M721SpecialistClass =
      reg === "small_gemm" ? "small_gemm" : reg === "medium_gemm" ? "medium_gemm" : "fused";
    out[reg] = {
      regime: reg,
      specialistClass,
      priorMeanPct: r2(mean),
      priorMedianPct: r2(med),
      priorSdPct: r2(priorSd),
      rawSdPct: r2(rawSd),
      trainingSamples: trainVals.length,
      priorSealedSamples: sealedVals.length,
      totalSamples: all.length,
      minSamplePct: all.length > 0 ? r2(Math.min(...all)) : 0,
      maxSamplePct: all.length > 0 ? r2(Math.max(...all)) : 0,
    };
  }
  return out;
}

function evalM720OnProbes(
  w: TrainingWorkloadData,
  probes: readonly ProbeRunRec[],
): boolean {
  const first5 = probes.slice(0, 5);
  const valid = first5.map((p) => p.sample).filter((s) => s.answerPassed && !s.excluded);
  const allBitExact = first5.length > 0 && first5.every((p) => p.sample.answerPassed);
  const baseMed = median(first5.map((p) => p.sample.baseCoreMs));
  const candMed = median(first5.map((p) => p.sample.candCoreMs));
  const searchMed = median(first5.map((p) => p.searchCostMs));
  const isGemm = w.specialistClass === "small_gemm" || w.specialistClass === "medium_gemm";

  if (isGemm) {
    const g = evaluateM720GemmProbeGate({
      isGemm: true,
      allBitExact,
      diffs: valid.map((s) => s.baseCoreMs - s.candCoreMs),
      baseCoreMs: baseMed,
      noiseFloorPct: w.aaNoiseFloorPct,
    });
    return g.passed;
  }
  const usePaired = valid.length > 0 ? valid : first5.map((p) => p.sample).filter((s) => s.answerPassed);
  if (usePaired.length === 0) return false;
  const dec = evaluateM714PaybackController({
    extracted: {
      candidate: { candidateId: "cand", command: [], binaryPath: "", backend: "shiyan", flags: [] } as unknown as CandidateSpec,
      candidateRecords: usePaired.map((s, i) => ({
        kind: "CANDIDATE_EXEC" as const,
        candidateId: s.candidateId,
        repeatIndex: i,
        coreMs: s.candCoreMs,
        answerPassed: s.answerPassed,
        excluded: s.excluded,
      })),
      fallbackProbeRecords: usePaired.map((s, i) => ({
        kind: "FALLBACK_PROBE" as const,
        baselineId: "expert_openblas" as const,
        repeatIndex: i,
        coreMs: s.baseCoreMs,
        answerPassed: s.answerPassed,
        excluded: s.excluded,
      })),
      candidateOnlyMedianCoreMs: candMed,
      liveFallbackProbeCoreMs: baseMed,
      searchCostMedianCoreMs: searchMed,
      validPairedSamples: usePaired,
    },
    amortizedExperienceCoreMs: w.amortizedArtifactMs,
    noiseFloorPct: w.aaNoiseFloorPct,
    workload: w.workload,
  });
  return dec.action !== "SKIP_TO_BEST_FREE";
}

function evalM721OnProbes(
  probes: readonly ProbeRunRec[],
  noiseFloorPct: number,
  classPrior: M721ClassPrior,
  config: M721ProbeDecisionConfig,
  shiftPct = 0,
): { deployed: boolean; retried: boolean; extraProbeMs: number } {
  const baseSlice = probes.slice(0, config.baseProbePairs);
  const runEval = (slice: readonly ProbeRunRec[], allowRetry: boolean) => {
    const valid = slice.map((p) => p.sample).filter((s) => s.answerPassed && !s.excluded);
    const allBitExact = slice.length > 0 && slice.every((p) => p.sample.answerPassed);
    const baseMed = median(slice.map((p) => p.sample.baseCoreMs));
    const shiftMs = (shiftPct / 100) * baseMed;
    const diffs = valid.map((s) => s.baseCoreMs - s.candCoreMs + shiftMs);
    return evaluateM721EmpiricalBayesProbeGate({
      allBitExact,
      diffs,
      baseCoreMs: baseMed,
      noiseFloorPct,
      classPrior,
      config,
      allowRetry,
    });
  };

  const init = runEval(baseSlice, config.retryProbePairs > 0);
  if (init.verdict === "INCONCLUSIVE" && config.retryProbePairs > 0) {
    const fullSlice = probes.slice(0, config.baseProbePairs + config.retryProbePairs);
    const fin = runEval(fullSlice, false);
    const extraProbeMs = fullSlice.slice(5).reduce((a, p) => a + p.searchCostMs, 0);
    return { deployed: fin.verdict === "DEPLOY", retried: true, extraProbeMs };
  }
  const extraProbeMs = baseSlice.slice(5).reduce((a, p) => a + p.searchCostMs, 0);
  return { deployed: init.verdict === "DEPLOY", retried: false, extraProbeMs };
}

async function runProbeBatch(input: {
  workload: MatrixWorkload;
  candidate: CandidateSpec;
  bestFreeCandidate: CandidateSpec;
  seeds: readonly number[];
  workDir: string;
}): Promise<ProbeRunRec[]> {
  const out: ProbeRunRec[] = [];
  for (let i = 0; i < input.seeds.length; i++) {
    const p = await runM714SymmetricPairedSearchProbe({
      workload: input.workload,
      candidate: input.candidate,
      bestFreeCandidate: input.bestFreeCandidate,
      workDir: path.join(input.workDir, "p-" + i),
      pairSeed: input.seeds[i]!,
    });
    out.push({ searchCostMs: p.searchCostMs, sample: p.pairedSearchSample });
  }
  return out;
}

async function main(): Promise<void> {
  const cal = verifyM721ReusedCalibration();
  assert.equal(cal.passed, true, "Calibration reuse check failed");
  const exp720 = loadM720VerifiedExperience();
  ensureM711Binaries();
  const host = readM711HostProfile();

  const { byRegime: priorSealedByRegime, sha256s: priorSealedSha256s } = loadPriorSealedSpeedups();
  console.log("Loaded pre-M720 sealed speedups:", priorSealedByRegime);

  // Verify all 3 M720 prebuilt binaries
  const artifacts = {
    small_gemm: loadAndVerifyM720PrebuiltArtifact({ specialistClass: "small_gemm", manifest: exp720.prebuiltManifest, host }),
    medium_gemm: loadAndVerifyM720PrebuiltArtifact({ specialistClass: "medium_gemm", manifest: exp720.prebuiltManifest, host }),
    fused: loadAndVerifyM720PrebuiltArtifact({ specialistClass: "fused", manifest: exp720.prebuiltManifest, host }),
  };

  const runDir = "/tmp/m721-train-loso";
  mkdirSync(runDir, { recursive: true });
  const trainData: TrainingWorkloadData[] = [];

  for (const seed of M721_TRAINING_SEEDS) {
    const ws = deriveWorkloads(seed, "dev" as "heldout").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
    for (let wi = 0; wi < ws.length; wi++) {
      const w = ws[wi]!;
      const regime = m712RegimeFor(w);
      const specialistClass = m720SpecialistClassFor(w);
      const art = artifacts[specialistClass];
      const candSpec = m720CandidateSpec(art.variantId, art.binaryPath);
      const wDir = path.join(runDir, w.workloadId);
      mkdirSync(wDir, { recursive: true });

      const aa = await measureM711Aa(w, path.join(wDir, "aa"), seed + wi * 31);
      const base5Seeds = searchSeedsFor(seed, wi, 5);
      const freeByArm: { arm: BaselineArmId; exec: number; total100: number; cand: CandidateSpec }[] = [];
      for (const arm of FREE_ARMS) {
        const recs = [];
        for (const s of base5Seeds.slice(0, 3)) {
          recs.push(await runM711BaselineArm({ arm, workload: w, budget: 1, seed: s, workDir: path.join(wDir, "free-" + arm + "-" + s) }));
        }
        const search = median(recs.map((r) => r.searchCostMs));
        const exec = median(recs.map((r) => r.chosen.costMs));
        freeByArm.push({ arm, exec, total100: search + 100 * exec, cand: recs[recs.length - 1]!.chosen.candidate });
      }
      freeByArm.sort((a, b) => a.total100 - b.total100);
      const sharedFree = freeByArm[0]!;
      // Slower adversarial candidate: DEFAULTS (naive) if it isn't bestFree, otherwise the slowest free arm
      const slowerArm = freeByArm.find((f) => f.arm === "DEFAULTS" && f.arm !== sharedFree.arm) ?? freeByArm[freeByArm.length - 1]!;

      const all12Seeds: number[] = [...base5Seeds];
      for (let i = 5; i < MAX_PROBE_PAIRS; i++) all12Seeds.push(seed + wi * 751 + 1000 + i * 37);

      const posProbes = await runProbeBatch({
        workload: w,
        candidate: candSpec,
        bestFreeCandidate: sharedFree.cand,
        seeds: all12Seeds,
        workDir: path.join(wDir, "pos"),
      });
      const advNullProbes = await runProbeBatch({
        workload: w,
        candidate: sharedFree.cand,
        bestFreeCandidate: sharedFree.cand,
        seeds: all12Seeds.map((s) => s + 50000),
        workDir: path.join(wDir, "adv-null"),
      });
      const advSlowerProbes = await runProbeBatch({
        workload: w,
        candidate: slowerArm.cand,
        bestFreeCandidate: sharedFree.cand,
        seeds: all12Seeds.map((s) => s + 90000),
        workDir: path.join(wDir, "adv-slower"),
      });

      const posBaseMed = median(posProbes.map((p) => p.sample.baseCoreMs));
      const posValidDiffs = posProbes.map((p) => p.sample).filter((s) => s.answerPassed && !s.excluded).map((s) => s.baseCoreMs - s.candCoreMs);
      const posTrueSpeedupPct = r2((hodgesLehmannPoint(posValidDiffs) / Math.max(1e-6, posBaseMed)) * 100);

      const slowBaseMed = median(advSlowerProbes.map((p) => p.sample.baseCoreMs));
      const slowValidDiffs = advSlowerProbes.map((p) => p.sample).filter((s) => s.answerPassed && !s.excluded).map((s) => s.candCoreMs - s.baseCoreMs);
      const advSlowerTrueDeltaPct = r2((hodgesLehmannPoint(slowValidDiffs) / Math.max(1e-6, slowBaseMed)) * 100);

      trainData.push({
        seed,
        workload: w,
        regime,
        specialistClass,
        bestFreeArm: sharedFree.arm,
        buildMs: art.fullBuildMs,
        amortizedArtifactMs: art.billedAmortizedArtifactCoreMs,
        aaNoiseFloorPct: aa.noiseFloorPct,
        posProbes,
        posTrueSpeedupPct,
        advNullProbes,
        advSlowerProbes,
        advSlowerTrueDeltaPct,
      });
      console.log(
        "[TRAIN] " + w.workloadId + " (" + regime + "): trueSpeedup=" + posTrueSpeedupPct.toFixed(1) + "%, advSlowerDelta=+" + advSlowerTrueDeltaPct.toFixed(1) + "%, aa=" + aa.noiseFloorPct.toFixed(2) + "%",
      );
    }
  }

  // Candidate grid: choose baseProbePairs, retryProbePairs, and EB parameters on training via 8-fold LOSO
  const candidateGrid: { label: string; config: M721ProbeDecisionConfig }[] = [];
  for (const baseProbePairs of [5, 6, 7]) {
    for (const retryProbePairs of [2, 3]) {
      for (const maxPriorWeight of [0.35, 0.45, 0.55]) {
        for (const posteriorZ of [0.75, 1.0, 1.25]) {
          candidateGrid.push({
            label: "K" + baseProbePairs + "_R" + retryProbePairs + "_w" + Math.round(maxPriorWeight * 100) + "_z" + Math.round(posteriorZ * 100),
            config: {
              baseProbePairs,
              retryProbePairs,
              minValidPairs: 3,
              minProbeSePct: 3.5,
              minPriorSdPct: 8.0,
              maxPriorWeight,
              posteriorZ,
              minPosteriorThresholdPct: 2.0,
              noiseFloorScale: 0.5,
              inconclusiveFloorPct: 1.5,
              negativeVetoPct: -2.0,
              maxNegativeMajorityFrac: 0.25,
            },
          });
        }
      }
    }
  }

  // Baseline M720 gate on the exact same 32 training workloads (first 5 pairs)
  let m720PosFalseFallbacks = 0;
  let m720AdvNullFalseDeploys = 0;
  let m720AdvSlowerFalseDeploys = 0;
  const m720DeployedById = new Map<string, boolean>();
  for (const w of trainData) {
    const depPos = evalM720OnProbes(w, w.posProbes);
    m720DeployedById.set(w.workload.workloadId, depPos);
    if (!depPos && w.posTrueSpeedupPct > 5.0) m720PosFalseFallbacks++;
    if (evalM720OnProbes(w, w.advNullProbes)) m720AdvNullFalseDeploys++;
    if (evalM720OnProbes(w, w.advSlowerProbes)) m720AdvSlowerFalseDeploys++;
  }

  const positiveEligible = trainData.filter((w) => w.posTrueSpeedupPct > 5.0);
  const losoResults: M721LosoCandidateEval[] = [];

  for (const cand of candidateGrid) {
    let posFalseFallbacks = 0;
    let posRetries = 0;
    let extraProbeMsSum = 0;
    let extraProbePctBuildSum = 0;
    let advNullFalseDeploys = 0;
    let advSlowerFalseDeploys = 0;
    let advWorstRegPct = 0;
    let shiftedM4FalseDeploys = 0;
    let shiftedM8FalseDeploys = 0;

    for (const heldSeed of M721_TRAINING_SEEDS) {
      const foldTrain = trainData.filter((w) => w.seed !== heldSeed);
      const foldVal = trainData.filter((w) => w.seed === heldSeed);
      const foldPriors = fitClassPriors(foldTrain, priorSealedByRegime, cand.config.minPriorSdPct);

      for (const w of foldVal) {
        const prior = foldPriors[w.regime];
        const posEval = evalM721OnProbes(w.posProbes, w.aaNoiseFloorPct, prior, cand.config, 0);
        if (!posEval.deployed && w.posTrueSpeedupPct > 5.0) posFalseFallbacks++;
        if (posEval.retried) posRetries++;
        extraProbeMsSum += posEval.extraProbeMs;
        extraProbePctBuildSum += (posEval.extraProbeMs / Math.max(1, w.buildMs)) * 100;

        const nullEval = evalM721OnProbes(w.advNullProbes, w.aaNoiseFloorPct, prior, cand.config, 0);
        if (nullEval.deployed) advNullFalseDeploys++;

        const slowEval = evalM721OnProbes(w.advSlowerProbes, w.aaNoiseFloorPct, prior, cand.config, 0);
        if (slowEval.deployed) {
          advSlowerFalseDeploys++;
          if (w.advSlowerTrueDeltaPct > advWorstRegPct) advWorstRegPct = w.advSlowerTrueDeltaPct;
        }

        const m4Eval = evalM721OnProbes(w.advNullProbes, w.aaNoiseFloorPct, prior, cand.config, -4.0);
        if (m4Eval.deployed) shiftedM4FalseDeploys++;
        const m8Eval = evalM721OnProbes(w.advNullProbes, w.aaNoiseFloorPct, prior, cand.config, -8.0);
        if (m8Eval.deployed) shiftedM8FalseDeploys++;
      }
    }

    const posRate = (posFalseFallbacks / Math.max(1, positiveEligible.length)) * 100;
    const nullRate = (advNullFalseDeploys / trainData.length) * 100;
    const slowRate = (advSlowerFalseDeploys / trainData.length) * 100;
    const m4Rate = (shiftedM4FalseDeploys / trainData.length) * 100;
    const m8Rate = (shiftedM8FalseDeploys / trainData.length) * 100;
    const avgExtraMs = extraProbeMsSum / trainData.length;
    const avgExtraPctBuild = extraProbePctBuildSum / trainData.length;

    // Objective: strictly penalize any adversarial slower false-deploy or >5% regression,
    // penalize false fallbacks heavily (each loses ~350ms + build), penalize null/-4%/-8% false deploys,
    // and prefer lower extra probe overhead.
    const score =
      100 -
      posRate * 2.5 -
      slowRate * 10.0 -
      (advWorstRegPct > 5.0 ? 500 : 0) -
      m8Rate * 5.0 -
      m4Rate * 2.0 -
      nullRate * 0.8 -
      avgExtraMs * 0.08;

    losoResults.push({
      candidateLabel: cand.label,
      config: cand.config,
      positiveWorkloads: positiveEligible.length,
      positiveFalseFallbacks: posFalseFallbacks,
      positiveFalseFallbackRatePct: r2(posRate),
      positiveRetriesTriggered: posRetries,
      avgExtraProbeMs: r1(avgExtraMs),
      avgExtraProbePctOfBuild: r1(avgExtraPctBuild),
      adversarialNullWorkloads: trainData.length,
      adversarialNullFalseDeploys: advNullFalseDeploys,
      adversarialNullFalseDeployRatePct: r2(nullRate),
      adversarialSlowerWorkloads: trainData.length,
      adversarialSlowerFalseDeploys: advSlowerFalseDeploys,
      adversarialSlowerFalseDeployRatePct: r2(slowRate),
      adversarialWorstRegressionPct: r2(advWorstRegPct),
      shiftedMinus4FalseDeployRatePct: r2(m4Rate),
      shiftedMinus8FalseDeployRatePct: r2(m8Rate),
      m720PositiveFalseFallbacks: m720PosFalseFallbacks,
      m720PositiveFalseFallbackRatePct: r2((m720PosFalseFallbacks / Math.max(1, positiveEligible.length)) * 100),
      m720AdversarialNullFalseDeploys: m720AdvNullFalseDeploys,
      m720AdversarialSlowerFalseDeploys: m720AdvSlowerFalseDeploys,
      score: r2(score),
      selected: false,
    });
  }

  // Sort by score desc; pick the top candidate that satisfies adversarial safety (worstReg <= 5%, slowRate == 0)
  losoResults.sort((a, b) => b.score - a.score);
  const safeIdx = losoResults.findIndex((c) => c.adversarialWorstRegressionPct <= 5.0 && c.adversarialSlowerFalseDeploys === 0);
  const chosenIdx = safeIdx >= 0 ? safeIdx : 0;
  const finalLoso = losoResults.map((c, idx) => ({ ...c, selected: idx === chosenIdx }));
  const selected = finalLoso[chosenIdx]!;

  // Fit final class priors on all 8 training seeds + pre-M720 sealed receipts
  const finalClassPriors = fitClassPriors(trainData, priorSealedByRegime, selected.config.minPriorSdPct);

  // Per-workload summary using LOSO predictions for the selected config
  const trainingSummaries: M721TrainingWorkloadSummary[] = [];
  for (const heldSeed of M721_TRAINING_SEEDS) {
    const foldTrain = trainData.filter((w) => w.seed !== heldSeed);
    const foldVal = trainData.filter((w) => w.seed === heldSeed);
    const foldPriors = fitClassPriors(foldTrain, priorSealedByRegime, selected.config.minPriorSdPct);
    for (const w of foldVal) {
      const prior = foldPriors[w.regime];
      const posEv = evalM721OnProbes(w.posProbes, w.aaNoiseFloorPct, prior, selected.config, 0);
      const nullEv = evalM721OnProbes(w.advNullProbes, w.aaNoiseFloorPct, prior, selected.config, 0);
      const slowEv = evalM721OnProbes(w.advSlowerProbes, w.aaNoiseFloorPct, prior, selected.config, 0);
      const meanPairCostMs = r2(w.posProbes.reduce((a, p) => a + p.searchCostMs, 0) / w.posProbes.length);
      trainingSummaries.push({
        seed: w.seed,
        workloadId: w.workload.workloadId,
        regime: w.regime,
        specialistClass: w.specialistClass,
        bestFreeArm: w.bestFreeArm,
        aaNoiseFloorPct: r2(w.aaNoiseFloorPct),
        trueSpeedupPct: w.posTrueSpeedupPct,
        meanPairCostMs,
        m720Deployed: m720DeployedById.get(w.workload.workloadId) ?? false,
        m721Deployed: posEv.deployed,
        m721Retried: posEv.retried,
        m721ExtraProbeMs: r1(posEv.extraProbeMs),
        advNullM721Deployed: nullEv.deployed,
        advSlowerM721Deployed: slowEv.deployed,
        advSlowerTrueDeltaPct: w.advSlowerTrueDeltaPct,
      });
    }
  }

  const body: Omit<M721ExperienceReceipt, "receiptSha256"> = {
    milestone: "M721",
    kind: "m721_robust_probe_eb_experience",
    createdAtUtc: new Date().toISOString(),
    trainingSeeds: M721_TRAINING_SEEDS,
    priorSealedReceiptRelPaths: M721_PRIOR_SEALED_RECEIPT_REL_PATHS,
    priorSealedReceiptSha256s: priorSealedSha256s,
    reusedM720ExperienceReceiptSha256: exp720.receiptSha256,
    prebuiltManifest: exp720.prebuiltManifest,
    preProbePriors: exp720.priors,
    preProbeRoutingCoreMs: exp720.preProbeRoutingCoreMs,
    classPriors: finalClassPriors,
    selectedConfig: selected.config,
    losoCandidates: finalLoso.slice(0, 12),
    trainingWorkloads: trainingSummaries,
  };
  const receipt: M721ExperienceReceipt = {
    ...body,
    receiptSha256: sha256Canonical(body),
  };

  const outPath = path.join(process.cwd(), M721_EXPERIENCE_RECEIPT_REL_PATH);
  writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n", "utf8");

  console.log("\n=== M721 LOSO SELECTED CONFIG ===");
  console.log(JSON.stringify(selected, null, 2));
  console.log("\n=== M721 FINAL CLASS PRIORS ===");
  console.log(JSON.stringify(finalClassPriors, null, 2));
  console.log("Wrote " + M721_EXPERIENCE_RECEIPT_REL_PATH + " sha=" + receipt.receiptSha256.slice(0, 12));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
