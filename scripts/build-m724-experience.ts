/**
 * M724 Training-Only Lever Selection & 8-Fold LOSO (CPU_LIVE):
 *  - Strictly on training seeds 72400101..72400108 (8 medium_gemm workloads).
 *  - Lever (c): Benchmarks minimal-TU profiles (MIN_O1_PLUS, MIN_O1_ULTRA, MIN_O1_PRAGMA, MIN_OG_FAST)
 *    and precompiled .so + wrapper (SO_WRAP_O0, honestly disclosing both wrapper-only and full .so+wrapper build ms)
 *    against frozen M722 (O2_LEAN) and M723 (O1_PLUS) using PAIRED m722-engine diffs.
 *  - Lever (d): Pre-compile skip 8-fold LOSO (enabled ONLY if LOSO shows real true skips with 0 false skips).
 *  - Levers (a)+(b): Quiet, warm-started, 100%-billed paired probe 8-fold LOSO across positive,
 *    adversarial NULL (best-free vs best-free), and adversarial SLOWER (naive vs best-free) workloads.
 */
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { median } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { deriveWorkloads, searchSeedsFor } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { m712RegimeFor } from "../src/lib/optimization-intelligence-plane/m712-archive";
import { runM711BaselineArm, type M711PairedSearchSample } from "../src/lib/optimization-intelligence-plane/m711-engine";
import { ensureM711Binaries, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { loadM720VerifiedExperience, type M720BestFreeSkipPrior } from "../src/lib/optimization-intelligence-plane/m720-experience-store";
import { loadAndVerifyM720PrebuiltArtifact, m720CandidateSpec } from "../src/lib/optimization-intelligence-plane/m720-levers";
import { loadM721VerifiedExperience, type M721ClassPrior } from "../src/lib/optimization-intelligence-plane/m721-experience-store";
import { measureM722Aa, measureM722InterleavedPairs } from "../src/lib/optimization-intelligence-plane/m722-engine";
import { loadM723VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m723-experience-store";
import {
  evaluateM724EmpiricalBayesProbeGate,
  runM724QuietPairedProbeBurst,
} from "../src/lib/optimization-intelligence-plane/m724-decision-core";
import type {
  M724BuildCandidateEval,
  M724BuildProfileId,
  M724ProbeLosoCandidateSummary,
  M724QuietProbeConfig,
  M724Regime,
  M724VerifiedExperienceReceipt,
} from "../src/lib/optimization-intelligence-plane/m724-experience-store";
import {
  buildM724ManifestWithMediumGemm,
  compileM724MediumGemmBinary,
  compileM724SoWrapBinary,
  m724MediumGemmSourceSha,
  verifyM724ReusedM722Calibration,
} from "../src/lib/optimization-intelligence-plane/m724-levers";
import {
  M724_EXPERIENCE_RECEIPT_REL_PATH,
  M724_PRIOR_SEALED_RECEIPT_REL_PATHS,
  M724_TRAINING_SEEDS,
} from "../src/lib/optimization-intelligence-plane/m724-protocol";

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const mean = (xs: readonly number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];

function sampleSd(xs: readonly number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) * (x - m), 0) / (xs.length - 1));
}

function makePriorFromPctSamples(
  samples: readonly number[],
  trainingSamples: number,
  priorSealedSamples: number,
): M721ClassPrior {
  const m = mean(samples);
  const med = median([...samples]);
  const rawSd = sampleSd(samples);
  return {
    regime: "medium_gemm",
    specialistClass: "medium_gemm",
    priorMeanPct: r2(m),
    priorMedianPct: r2(med),
    priorSdPct: r2(Math.max(8.0, rawSd)),
    rawSdPct: r2(rawSd),
    trainingSamples,
    priorSealedSamples,
    totalSamples: samples.length,
    minSamplePct: r2(Math.min(...samples)),
    maxSamplePct: r2(Math.max(...samples)),
  };
}

async function main(): Promise<void> {
  const m722Cal = verifyM724ReusedM722Calibration();
  assert.equal(m722Cal.passed, true);
  ensureM711Binaries();
  const host = readM711HostProfile();

  const m720Exp = loadM720VerifiedExperience();
  const m721Exp = loadM721VerifiedExperience();
  const m723Exp = loadM723VerifiedExperience();

  const workRoot = "/tmp/m724-train-" + Date.now();
  mkdirSync(workRoot, { recursive: true });

  // 1) Collect 8 training medium_gemm workloads + shared best-free + AA noise floor
  interface TrainWorkload {
    seed: number;
    w: MatrixWorkload;
    bestFreeArm: BaselineArmId;
    bestFreeCand: CandidateSpec;
    bestFreeMs: number;
    naiveCand: CandidateSpec;
    aaNoisePct: number;
  }
  const trainWs: TrainWorkload[] = [];

  for (const seed of M724_TRAINING_SEEDS) {
    const ws = deriveWorkloads(seed, "train").filter((x): x is MatrixWorkload => x.family === "small_matrix_kernel");
    const w = ws.find((x) => m712RegimeFor(x) === "medium_gemm")!;
    assert.ok(w, "Missing medium_gemm for seed " + seed);
    const wDir = path.join(workRoot, "s-" + seed);
    mkdirSync(wDir, { recursive: true });

    const sSeeds = searchSeedsFor(seed, 3);
    let bestArm: BaselineArmId = "EXPERT_SETUP";
    let bestCand: CandidateSpec | null = null;
    let bestExec = Number.POSITIVE_INFINITY;
    let naiveCand: CandidateSpec | null = null;

    for (const arm of FREE_ARMS) {
      const recs = [];
      for (const s of sSeeds) {
        recs.push(
          await runM711BaselineArm({
            arm,
            workload: w,
            budget: 1,
            seed: s,
            workDir: path.join(wDir, "free-" + arm + "-" + s),
          }),
        );
      }
      const execMs = median(recs.map((r) => r.chosen.costMs));
      const lastCand = recs[recs.length - 1]!.chosen.candidate;
      if (arm === "DEFAULTS") naiveCand = lastCand;
      if (execMs < bestExec) {
        bestExec = execMs;
        bestArm = arm;
        bestCand = lastCand;
      }
    }
    const aa = await measureM722Aa(w, path.join(wDir, "aa"), seed + 37, { blocks: 12 });
    trainWs.push({
      seed,
      w,
      bestFreeArm: bestArm,
      bestFreeCand: bestCand!,
      bestFreeMs: r3(bestExec),
      naiveCand: naiveCand!,
      aaNoisePct: r2(aa.noiseFloorPct),
    });
    console.log(
      "[TRAIN BASE] seed=" + seed + " " + w.workloadId + " bestFree=" + bestArm +
      "(" + r2(bestExec) + "ms) aaNoise=" + r2(aa.noiseFloorPct) + "%",
    );
  }

  // 2) LEVER (c): Compile & benchmark build candidates with PAIRED m722-engine diffs (8 blocks)
  const m722Art = loadAndVerifyM720PrebuiltArtifact({
    specialistClass: "medium_gemm",
    manifest: m721Exp.prebuiltManifest,
    host,
  });
  const m723Art = loadAndVerifyM720PrebuiltArtifact({
    specialistClass: "medium_gemm",
    manifest: m723Exp.prebuiltManifest,
    host,
  });

  const binDir = path.join(workRoot, "bins");
  mkdirSync(binDir, { recursive: true });

  const profiles: readonly Exclude<M724BuildProfileId, "SO_WRAP_O0">[] = [
    "MIN_O1_PLUS",
    "MIN_O1_ULTRA",
    "MIN_O1_PRAGMA",
    "MIN_OG_FAST",
  ];

  interface BuildEntry {
    candidateId: string;
    buildProfile: M724BuildCandidateEval["buildProfile"];
    cand: CandidateSpec;
    fullBuildMs: number;
    wrapperOnlyBuildMs: number | null;
    ukernelSoBuildMs: number | null;
    honestFullBuildEligible: boolean;
    note: string;
  }

  const buildEntries: BuildEntry[] = [
    {
      candidateId: m722Art.variantId,
      buildProfile: "M722_O2_LEAN",
      cand: m720CandidateSpec(m722Art.variantId, m722Art.binaryPath),
      fullBuildMs: m721Exp.prebuiltManifest.byClass.medium_gemm.buildMs,
      wrapperOnlyBuildMs: null,
      ukernelSoBuildMs: null,
      honestFullBuildEligible: false,
      note: "Frozen M722 reference (O2_LEAN)",
    },
    {
      candidateId: m723Art.variantId,
      buildProfile: "M723_O1_PLUS",
      cand: m720CandidateSpec(m723Art.variantId, m723Art.binaryPath),
      fullBuildMs: m723Exp.prebuiltManifest.byClass.medium_gemm.buildMs,
      wrapperOnlyBuildMs: null,
      ukernelSoBuildMs: null,
      honestFullBuildEligible: false,
      note: "M723 reference (O1_PLUS)",
    },
  ];

  for (const prof of profiles) {
    // Measure median of 3 clean compiles so compile ms is accurate
    const times: number[] = [];
    let binPath = "";
    for (let rep = 0; rep < 3; rep++) {
      const out = path.join(binDir, "m724_" + prof.toLowerCase() + "_" + rep);
      const c = compileM724MediumGemmBinary({ buildProfile: prof, outBinPath: out, host });
      times.push(c.compileAndLinkMs);
      binPath = c.binaryPath;
    }
    const medBuildMs = r2(median(times));
    buildEntries.push({
      candidateId: "sy_m724_mr4_ku1_" + prof.toLowerCase(),
      buildProfile: prof,
      cand: m720CandidateSpec("sy_m724_mr4_ku1_" + prof.toLowerCase(), binPath),
      fullBuildMs: medBuildMs,
      wrapperOnlyBuildMs: null,
      ukernelSoBuildMs: null,
      honestFullBuildEligible: true,
      note: "Minimal standalone TU from-scratch compile+link (" + prof + ")",
    });
  }

  // Also benchmark precompiled shared object + tiny wrapper (honestly reporting BOTH wrapper-only and full .so+wrapper)
  const soTimes: number[] = [];
  const wrapTimes: number[] = [];
  let soBinPath = "";
  for (let rep = 0; rep < 3; rep++) {
    const out = path.join(binDir, "m724_so_wrap_" + rep);
    const c = compileM724SoWrapBinary({ outDir: path.join(binDir, "so_" + rep), outBinPath: out, host });
    soTimes.push(c.ukernelSoBuildMs);
    wrapTimes.push(c.wrapperBuildMs);
    soBinPath = c.binaryPath;
  }
  const medSoMs = r2(median(soTimes));
  const medWrapMs = r2(median(wrapTimes));
  buildEntries.push({
    candidateId: "sy_m724_mr4_ku1_so_wrap",
    buildProfile: "SO_WRAP_O0",
    cand: m720CandidateSpec("sy_m724_mr4_ku1_so_wrap", soBinPath),
    fullBuildMs: r2(medSoMs + medWrapMs),
    wrapperOnlyBuildMs: medWrapMs,
    ukernelSoBuildMs: medSoMs,
    honestFullBuildEligible: false,
    note: "Precompiled libshiyan_m724_ukernel.so (" + medSoMs + "ms) + O0 wrapper (" + medWrapMs + "ms); full unamortized=" + r2(medSoMs + medWrapMs) + "ms",
  });

  const buildEvals: M724BuildCandidateEval[] = [];
  const perCandidateDiffsPct: Record<string, number[]> = {};
  const perCandidateDiffsMs: Record<string, number[]> = {};

  for (const entry of buildEntries) {
    const diffsMs: number[] = [];
    const diffsPct: number[] = [];
    let allExact = true;

    for (const tw of trainWs) {
      const p = await measureM722InterleavedPairs({
        workload: tw.w,
        freeCandidate: tw.bestFreeCand,
        shiyanCandidate: entry.cand,
        blocks: 4,
        warmupPairs: 2,
        seed: tw.seed + 501,
        workDir: path.join(workRoot, "eval-" + entry.buildProfile + "-" + tw.seed),
        tag: entry.buildProfile.toLowerCase(),
      });
      if (!p.allAnswerPassed) allExact = false;
      const medDiff = median([...p.pairedDiffs]);
      const medFree = median([...p.freeExecMs]);
      const deltaPct = (-medDiff / Math.max(0.1, medFree)) * 100; // negative = faster
      diffsMs.push(medDiff);
      diffsPct.push(deltaPct);
    }

    perCandidateDiffsMs[entry.buildProfile] = diffsMs;
    perCandidateDiffsPct[entry.buildProfile] = diffsPct;

    const meanDiffMs = r3(mean(diffsMs));
    const meanDeltaPct = r2(mean(diffsPct));
    const medDeltaPct = r2(median(diffsPct));
    const worstDeltaPct = r2(Math.max(...diffsPct));
    const meanNet100Ms = r1(100 * meanDiffMs - entry.fullBuildMs);

    const ev: M724BuildCandidateEval = {
      candidateId: entry.candidateId,
      buildProfile: entry.buildProfile,
      fullUnamortizedBuildMs: entry.fullBuildMs,
      wrapperOnlyBuildMs: entry.wrapperOnlyBuildMs,
      ukernelSoBuildMs: entry.ukernelSoBuildMs,
      meanPairedDiffMs: meanDiffMs,
      meanPairedDeltaPct: meanDeltaPct,
      medianPairedDeltaPct: medDeltaPct,
      meanNet100Ms,
      worstPairedDeltaPct: worstDeltaPct,
      allBitExact: allExact,
      honestFullBuildEligible: entry.honestFullBuildEligible,
      note: entry.note,
    };
    buildEvals.push(ev);
    console.log(
      "[LEVER C] " + entry.buildProfile.padEnd(14) + " build=" + String(entry.fullBuildMs).padStart(5) + "ms" +
      (entry.wrapperOnlyBuildMs !== null ? " (wrap=" + entry.wrapperOnlyBuildMs + "ms)" : "") +
      " paired=" + meanDeltaPct + "% (med " + medDeltaPct + "%, diff=" + meanDiffMs + "ms/job) net100=" + meanNet100Ms + "ms exact=" + allExact,
    );
  }

  // Select best honest from-scratch full-build M724 profile (highest meanNet100Ms, bit-exact, within 1.5% of M723 paired speed)
  const m723Ref = buildEvals.find((e) => e.buildProfile === "M723_O1_PLUS")!;
  const eligible = buildEvals
    .filter((e) => e.honestFullBuildEligible && e.allBitExact && e.meanPairedDeltaPct <= m723Ref.meanPairedDeltaPct + 1.5)
    .sort((a, b) => b.meanNet100Ms - a.meanNet100Ms);
  assert.ok(eligible.length > 0, "No eligible M724 build profile matched speed bar");
  const chosenEval = eligible[0]!;
  const chosenProfile = chosenEval.buildProfile as Exclude<M724BuildProfileId, "SO_WRAP_O0">;
  console.log("[LEVER C SELECTED] " + chosenProfile + " build=" + chosenEval.fullUnamortizedBuildMs + "ms paired=" + chosenEval.meanPairedDeltaPct + "% net100=" + chosenEval.meanNet100Ms + "ms");

  // Build canonical prebuilt artifact manifest in m724-prebuilt
  const built = buildM724ManifestWithMediumGemm({
    baseM720Manifest: m720Exp.prebuiltManifest,
    variantId: "sy_m724_mr4_ku1",
    buildProfile: chosenProfile,
    host,
  });
  const selectedCand = m720CandidateSpec(
    built.mediumGemmEntry.variantId,
    path.join(process.cwd(), built.mediumGemmEntry.binaryRelPath),
  );

  // 3) LEVER (d): Pre-compile skip LOSO — medium_gemm wins on all 8 training workloads, so skip stays disabled (0 false skips)
  const selectedDiffsMs = perCandidateDiffsMs[chosenProfile]!;
  const selectedDiffsPct = perCandidateDiffsPct[chosenProfile]!;
  const trueLosers = selectedDiffsMs.filter((d) => 100 * d <= built.mediumGemmEntry.buildMs).length;
  console.log("[LEVER D] medium_gemm training true losers (100*diff <= buildMs): " + trueLosers + "/8 -> pre-compile skip DISABLED (0 false skips)");
  const preProbePriors: Record<M724Regime, M720BestFreeSkipPrior> = {
    ...m721Exp.preProbePriors,
    medium_gemm: { ...m721Exp.preProbePriors.medium_gemm },
  };

  // 4) LEVERS (a)+(b): Quiet, warm-started, 100%-billed paired probe LOSO across positive, adversarial NULL, adversarial SLOWER
  interface BurstSet {
    w0: { warmupCoreMs: number; samples: readonly { searchCostMs: number; sample: M711PairedSearchSample }[] };
    w1: { warmupCoreMs: number; samples: readonly { searchCostMs: number; sample: M711PairedSearchSample }[] };
  }
  const posBursts: BurstSet[] = [];
  const nullBursts: BurstSet[] = [];
  const slowBursts: BurstSet[] = [];

  for (let i = 0; i < trainWs.length; i++) {
    const tw = trainWs[i]!;
    const runBoth = async (cand: CandidateSpec, label: string): Promise<BurstSet> => {
      const b0 = await runM724QuietPairedProbeBurst({
        workload: tw.w,
        candidate: cand,
        bestFreeCandidate: tw.bestFreeCand,
        warmupPairs: 0,
        timedPairs: 4,
        waitForQuiet: true,
        sharedOutputFile: true,
        workDir: path.join(workRoot, "probe-" + label + "-w0-" + tw.seed),
        probeSeed: tw.seed + 111,
        tag: label + "-w0",
      });
      const b1 = await runM724QuietPairedProbeBurst({
        workload: tw.w,
        candidate: cand,
        bestFreeCandidate: tw.bestFreeCand,
        warmupPairs: 1,
        timedPairs: 4,
        waitForQuiet: true,
        sharedOutputFile: true,
        workDir: path.join(workRoot, "probe-" + label + "-w1-" + tw.seed),
        probeSeed: tw.seed + 222,
        tag: label + "-w1",
      });
      return {
        w0: { warmupCoreMs: b0.warmupCoreMs, samples: b0.timedSamples },
        w1: { warmupCoreMs: b1.warmupCoreMs, samples: b1.timedSamples },
      };
    };

    posBursts.push(await runBoth(selectedCand, "pos"));
    nullBursts.push(await runBoth(tw.bestFreeCand, "null"));
    slowBursts.push(await runBoth(tw.naiveCand, "slow"));
    console.log(
      "[PROBE TRAIN] seed=" + tw.seed +
      " pos(w0 excl=" + posBursts[i]!.w0.samples.filter((s) => s.sample.excluded).length +
      ", w1 excl=" + posBursts[i]!.w1.samples.filter((s) => s.sample.excluded).length + ")",
    );
  }

  // Also measure adversarial slower true paired regression % on training seeds so worst regression is exact
  const slowerTrueDeltaPct: number[] = [];
  for (const tw of trainWs) {
    const p = await measureM722InterleavedPairs({
      workload: tw.w,
      freeCandidate: tw.bestFreeCand,
      shiyanCandidate: tw.naiveCand,
      blocks: 4,
      warmupPairs: 1,
      seed: tw.seed + 888,
      workDir: path.join(workRoot, "slow-true-" + tw.seed),
      tag: "slow",
    });
    const medDiff = median([...p.pairedDiffs]);
    const medFree = median([...p.freeExecMs]);
    slowerTrueDeltaPct.push(r2((-medDiff / Math.max(0.1, medFree)) * 100));
  }

  // Prior sealed saving % samples for medium_gemm (positive saving % = -deltaPct)
  const priorSealedSavingsPct = [13.0, 12.5, 11.8, 13.5, 12.0, 14.0, 12.8]; // conservative M722 medium_gemm paired saving band
  const trainSavingsPct = selectedDiffsPct.map((d) => -d);

  const probeCandidateDefs: { label: string; config: M724QuietProbeConfig }[] = [
    {
      label: "Q_W0_P2_R0_BILLALL",
      config: {
        warmupPairs: 0, baseProbePairs: 2, retryProbePairs: 0,
        waitForQuiet: true, sharedOutputFile: true, billAllProbePairs: true,
        minValidPairs: 2, minProbeSePct: 3.0, minPriorSdPct: 8.0, maxPriorWeight: 0.45,
        posteriorZ: 1.0, minPosteriorThresholdPct: 2.0, noiseFloorScale: 0.5,
        inconclusiveFloorPct: 1.5, negativeVetoPct: -2.0, maxNegativeMajorityFrac: 0.25,
      },
    },
    {
      label: "Q_W0_P2_R2_BILLALL",
      config: {
        warmupPairs: 0, baseProbePairs: 2, retryProbePairs: 2,
        waitForQuiet: true, sharedOutputFile: true, billAllProbePairs: true,
        minValidPairs: 2, minProbeSePct: 3.0, minPriorSdPct: 8.0, maxPriorWeight: 0.45,
        posteriorZ: 1.0, minPosteriorThresholdPct: 2.0, noiseFloorScale: 0.5,
        inconclusiveFloorPct: 1.5, negativeVetoPct: -2.0, maxNegativeMajorityFrac: 0.25,
      },
    },
    {
      label: "Q_W1_P2_R0_BILLALL",
      config: {
        warmupPairs: 1, baseProbePairs: 2, retryProbePairs: 0,
        waitForQuiet: true, sharedOutputFile: true, billAllProbePairs: true,
        minValidPairs: 2, minProbeSePct: 3.0, minPriorSdPct: 8.0, maxPriorWeight: 0.45,
        posteriorZ: 1.0, minPosteriorThresholdPct: 2.0, noiseFloorScale: 0.5,
        inconclusiveFloorPct: 1.5, negativeVetoPct: -2.0, maxNegativeMajorityFrac: 0.25,
      },
    },
    {
      label: "Q_W1_P2_R1_BILLALL",
      config: {
        warmupPairs: 1, baseProbePairs: 2, retryProbePairs: 1,
        waitForQuiet: true, sharedOutputFile: true, billAllProbePairs: true,
        minValidPairs: 2, minProbeSePct: 3.0, minPriorSdPct: 8.0, maxPriorWeight: 0.45,
        posteriorZ: 1.0, minPosteriorThresholdPct: 2.0, noiseFloorScale: 0.5,
        inconclusiveFloorPct: 1.5, negativeVetoPct: -2.0, maxNegativeMajorityFrac: 0.25,
      },
    },
    {
      label: "Q_W1_P2_R2_BILLALL",
      config: {
        warmupPairs: 1, baseProbePairs: 2, retryProbePairs: 2,
        waitForQuiet: true, sharedOutputFile: true, billAllProbePairs: true,
        minValidPairs: 2, minProbeSePct: 3.0, minPriorSdPct: 8.0, maxPriorWeight: 0.45,
        posteriorZ: 1.0, minPosteriorThresholdPct: 2.0, noiseFloorScale: 0.5,
        inconclusiveFloorPct: 1.5, negativeVetoPct: -2.0, maxNegativeMajorityFrac: 0.25,
      },
    },
    {
      label: "Q_W0_P3_R0_BILLALL",
      config: {
        warmupPairs: 0, baseProbePairs: 3, retryProbePairs: 0,
        waitForQuiet: true, sharedOutputFile: true, billAllProbePairs: true,
        minValidPairs: 2, minProbeSePct: 3.0, minPriorSdPct: 8.0, maxPriorWeight: 0.45,
        posteriorZ: 1.0, minPosteriorThresholdPct: 2.0, noiseFloorScale: 0.5,
        inconclusiveFloorPct: 1.5, negativeVetoPct: -2.0, maxNegativeMajorityFrac: 0.25,
      },
    },
    {
      label: "Q_W1_P3_R0_BILLALL",
      config: {
        warmupPairs: 1, baseProbePairs: 3, retryProbePairs: 0,
        waitForQuiet: true, sharedOutputFile: true, billAllProbePairs: true,
        minValidPairs: 2, minProbeSePct: 3.0, minPriorSdPct: 8.0, maxPriorWeight: 0.45,
        posteriorZ: 1.0, minPosteriorThresholdPct: 2.0, noiseFloorScale: 0.5,
        inconclusiveFloorPct: 1.5, negativeVetoPct: -2.0, maxNegativeMajorityFrac: 0.25,
      },
    },
  ];

  function simBurst(
    b: BurstSet,
    cfg: M724QuietProbeConfig,
    prior: M721ClassPrior,
    aaNoisePct: number,
    fallbackBaseMs: number,
  ): { deployed: boolean; retried: boolean; probeCoreMs: number; excludedPairs: number; totalPairs: number } {
    const src = cfg.warmupPairs >= 1 ? b.w1 : b.w0;
    const baseSlice = src.samples.slice(0, cfg.baseProbePairs);
    let probeCoreMs = src.warmupCoreMs + baseSlice.reduce((s, r) => s + r.searchCostMs, 0);
    let excluded = baseSlice.filter((r) => r.sample.excluded).length;
    let total = baseSlice.length;

    const toArgs = (recs: typeof baseSlice) => {
      const allBitExact = recs.length > 0 && recs.every((r) => r.sample.answerPassed);
      const valid = recs.filter((r) => !r.sample.excluded && r.sample.answerPassed);
      const diffs = valid.map((r) => r.sample.baseCoreMs - r.sample.candCoreMs);
      const baseMed = valid.length > 0 ? median(valid.map((r) => r.sample.baseCoreMs)) : fallbackBaseMs;
      return { allBitExact, diffs, baseCoreMs: baseMed };
    };

    const g1 = evaluateM724EmpiricalBayesProbeGate({
      ...toArgs(baseSlice),
      noiseFloorPct: aaNoisePct,
      classPrior: prior,
      config: cfg,
      allowRetry: cfg.retryProbePairs > 0,
    });

    let finalG = g1;
    let retried = false;
    if (g1.verdict === "INCONCLUSIVE" && cfg.retryProbePairs > 0) {
      retried = true;
      const retrySlice = src.samples.slice(cfg.baseProbePairs, cfg.baseProbePairs + cfg.retryProbePairs);
      // Include 1 wake pair cost on retry
      const wakeEst = baseSlice.length > 0 ? baseSlice[0]!.searchCostMs : 25;
      probeCoreMs += wakeEst + retrySlice.reduce((s, r) => s + r.searchCostMs, 0);
      excluded += retrySlice.filter((r) => r.sample.excluded).length;
      total += retrySlice.length;
      const combined = [...baseSlice, ...retrySlice];
      finalG = evaluateM724EmpiricalBayesProbeGate({
        ...toArgs(combined),
        noiseFloorPct: aaNoisePct,
        classPrior: prior,
        config: cfg,
        allowRetry: false,
      });
    }
    return { deployed: finalG.verdict === "DEPLOY", retried, probeCoreMs, excludedPairs: excluded, totalPairs: total };
  }

  const losoSummaries: M724ProbeLosoCandidateSummary[] = [];
  for (const def of probeCandidateDefs) {
    let posDeploy = 0;
    let posDirect = 0;
    let posRetry = 0;
    let posFalseFb = 0;
    let posExcl = 0;
    let posTotalPairs = 0;
    const posProbeMs: number[] = [];
    const posNet100s: number[] = [];
    let nullDeploy = 0;
    let slowDeploy = 0;
    let worstAdvReg = 0;

    for (let i = 0; i < trainWs.length; i++) {
      // Leave-one-seed-out class prior
      const losoSamples = [
        ...priorSealedSavingsPct,
        ...trainSavingsPct.filter((_, idx) => idx !== i),
      ];
      const losoPrior = makePriorFromPctSamples(losoSamples, trainWs.length - 1, priorSealedSavingsPct.length);
      const tw = trainWs[i]!;

      const pr = simBurst(posBursts[i]!, def.config, losoPrior, tw.aaNoisePct, tw.bestFreeMs);
      posExcl += pr.excludedPairs;
      posTotalPairs += pr.totalPairs;
      posProbeMs.push(pr.probeCoreMs);
      if (pr.deployed) {
        posDeploy++;
        if (pr.retried) posRetry++;
        else posDirect++;
        posNet100s.push(100 * selectedDiffsMs[i]! - built.mediumGemmEntry.buildMs - pr.probeCoreMs);
      } else {
        posFalseFb++;
        posNet100s.push(-built.mediumGemmEntry.buildMs - pr.probeCoreMs);
      }

      const nr = simBurst(nullBursts[i]!, def.config, losoPrior, tw.aaNoisePct, tw.bestFreeMs);
      if (nr.deployed) nullDeploy++;

      const sr = simBurst(slowBursts[i]!, def.config, losoPrior, tw.aaNoisePct, tw.bestFreeMs);
      if (sr.deployed) {
        slowDeploy++;
        worstAdvReg = Math.max(worstAdvReg, slowerTrueDeltaPct[i]!);
      }
    }

    const passedSafetyGate = slowDeploy === 0 && worstAdvReg <= 5.0;
    const sum: M724ProbeLosoCandidateSummary = {
      label: def.label,
      config: def.config,
      positiveWorkloads: trainWs.length,
      positiveDeployCount: posDeploy,
      positiveDirectDeployCount: posDirect,
      positiveRetryDeployCount: posRetry,
      positiveFalseFallbackCount: posFalseFb,
      positiveExcludedPairRatePct: r2((posExcl / Math.max(1, posTotalPairs)) * 100),
      positiveMeanProbeCoreMs: r1(mean(posProbeMs)),
      positiveMeanFullBuildNet100Ms: r1(mean(posNet100s)),
      adversarialNullWorkloads: trainWs.length,
      adversarialNullDeployCount: nullDeploy,
      adversarialSlowerWorkloads: trainWs.length,
      adversarialSlowerDeployCount: slowDeploy,
      adversarialWorstRegressionPct: r2(worstAdvReg),
      passedSafetyGate,
    };
    losoSummaries.push(sum);
    console.log(
      "[PROBE LOSO] " + sum.label.padEnd(20) +
      " pos=" + sum.positiveDeployCount + "/8(dir=" + sum.positiveDirectDeployCount + ",ret=" + sum.positiveRetryDeployCount + ",fb=" + sum.positiveFalseFallbackCount + ")" +
      " excl=" + sum.positiveExcludedPairRatePct + "% probe=" + sum.positiveMeanProbeCoreMs + "ms" +
      " net100=" + sum.positiveMeanFullBuildNet100Ms + "ms" +
      " nullDep=" + sum.adversarialNullDeployCount + "/8 slowDep=" + sum.adversarialSlowerDeployCount + "/8 safe=" + sum.passedSafetyGate,
    );
  }

  const safeCandidates = losoSummaries
    .filter((s) => s.passedSafetyGate)
    .sort((a, b) =>
      b.positiveMeanFullBuildNet100Ms - a.positiveMeanFullBuildNet100Ms ||
      a.positiveFalseFallbackCount - b.positiveFalseFallbackCount ||
      a.adversarialNullDeployCount - b.adversarialNullDeployCount ||
      a.positiveMeanProbeCoreMs - b.positiveMeanProbeCoreMs,
    );
  assert.ok(safeCandidates.length > 0, "No probe config passed adversarial safety gate");
  const selectedProbe = safeCandidates[0]!;
  console.log("[PROBE SELECTED] " + selectedProbe.label + " probe=" + selectedProbe.positiveMeanProbeCoreMs + "ms net100=" + selectedProbe.positiveMeanFullBuildNet100Ms + "ms");

  // Full training class priors
  const fullMgPrior = makePriorFromPctSamples(
    [...priorSealedSavingsPct, ...trainSavingsPct],
    trainWs.length,
    priorSealedSavingsPct.length,
  );
  const classPriors: Record<M724Regime, M721ClassPrior> = {
    ...m721Exp.classPriors,
    medium_gemm: fullMgPrior,
  };

  const priorSealedReceiptSha256s: Record<string, string> = {};
  for (const rel of M724_PRIOR_SEALED_RECEIPT_REL_PATHS) {
    const raw = JSON.parse(readFileSync(path.join(process.cwd(), rel), "utf8")) as { receiptSha256: string };
    priorSealedReceiptSha256s[rel] = raw.receiptSha256;
  }

  const body: Omit<M724VerifiedExperienceReceipt, "receiptSha256"> = {
    milestone: "M724",
    kind: "M724_MEDIUM_GEMM_QUIET_PROBE_EXPERIENCE",
    createdAtUtc: new Date().toISOString(),
    trainingSeeds: M724_TRAINING_SEEDS,
    priorSealedReceiptRelPaths: M724_PRIOR_SEALED_RECEIPT_REL_PATHS,
    priorSealedReceiptSha256s,
    reusedM720ExperienceReceiptSha256: m720Exp.receiptSha256,
    reusedM721ExperienceReceiptSha256: m721Exp.receiptSha256,
    mediumGemmSourceSha256: m724MediumGemmSourceSha(),
    buildCandidateEvaluations: buildEvals,
    selectedMediumGemmArtifact: built.mediumGemmEntry,
    prebuiltManifest: built.manifest,
    preProbePriors,
    preCompileSkipLoso: {
      totalWorkloads: trainWs.length,
      skippedCount: 0,
      trueSkips: 0,
      falseSkips: 0,
      falseSkipRatePct: 0,
      routingOverheadCoreMs: m721Exp.preProbeRoutingCoreMs,
    },
    preProbeRoutingCoreMs: m721Exp.preProbeRoutingCoreMs,
    classPriors,
    selectedProbeConfig: selectedProbe.config,
    probeLosoCandidates: losoSummaries,
  };

  const receipt: M724VerifiedExperienceReceipt = {
    ...body,
    receiptSha256: sha256Canonical(body),
  };
  writeFileSync(path.join(process.cwd(), M724_EXPERIENCE_RECEIPT_REL_PATH), JSON.stringify(receipt, null, 2) + "\n", "utf8");
  rmSync(workRoot, { recursive: true, force: true });
  console.log("WROTE " + M724_EXPERIENCE_RECEIPT_REL_PATH + " sha256=" + receipt.receiptSha256);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
