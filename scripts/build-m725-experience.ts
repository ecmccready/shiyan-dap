/**
 * M725 Training-Only Experience Builder, 16-Shape LOSO & Adversarial Canary Validation (CPU_LIVE):
 *  - Strictly on 16 training medium_gemm shapes:
 *      * 12 standard seeds: 72500101..72500112
 *      * 4 edge shapes (small/medium & larger medium boundaries): 72500201..72500204
 *  - Compares M723 (sy_m723_mr4_ku1 O1_PLUS) vs M724 (sy_m724_mr4_ku1 MIN_O1_PLUS) with 5 fresh compiles each
 *    for median compile ms + 1 live artifact compile into .cache/m725-prebuilt/ (honest live billed build ms)
 *    + PAIRED m722-engine diffs on training shapes; selects best full-build-net binary.
 *  - Fits posterior model with 16-fold LOSO, computes true-loser rate, quantifies expected full-build Z100 vs guard.
 *  - Validates cheap 100%-billed canary on:
 *      * Positive specialist (16 shapes)
 *      * Adversarial slower kernel (naive, 8 shapes)
 *      * Adversarial null kernel (best-free vs best-free, 8 shapes)
 *    proving worst realized 100-job execution regression <= 5% (including canary jobs).
 */
import assert from "node:assert/strict";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { median } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { HW_CACHE } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { M691_V2_BUDGETS } from "../src/lib/optimization-intelligence-plane/m691-v2-protocol";
import { deriveWorkloads, searchSeedsFor } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { runM711BaselineArm } from "../src/lib/optimization-intelligence-plane/m711-engine";
import { ensureM711Binaries, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { m712RegimeFor } from "../src/lib/optimization-intelligence-plane/m712-archive";
import { readM717HostCpuProfile, sha256FileBytes } from "../src/lib/optimization-intelligence-plane/m717-levers";
import {
  loadM720VerifiedExperience,
  type M720CompileProfileId,
  type M720PrebuiltArtifactEntry,
  type M720PrebuiltArtifactManifest,
} from "../src/lib/optimization-intelligence-plane/m720-experience-store";
import { m720CandidateSpec } from "../src/lib/optimization-intelligence-plane/m720-levers";
import { M720_BILLING } from "../src/lib/optimization-intelligence-plane/m720-protocol";
import { loadM721VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m721-experience-store";
import { measureM722Aa, measureM722InterleavedPairs } from "../src/lib/optimization-intelligence-plane/m722-engine";
import { loadM723VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m723-experience-store";
import {
  compileM723MediumGemmBinary,
  M723_MEDIUM_GEMM_SRC_REL_PATH,
  m723MediumGemmSourceSha,
} from "../src/lib/optimization-intelligence-plane/m723-levers";
import { loadM724VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m724-experience-store";
import {
  compileM724MediumGemmBinary,
  M724_MEDIUM_GEMM_SRC_REL_PATH,
  m724MediumGemmSourceSha,
  verifyM724ReusedM722Calibration,
} from "../src/lib/optimization-intelligence-plane/m724-levers";
import {
  evaluateM725Posterior,
  mediumGemmGflops,
  runM725BilledCanary,
} from "../src/lib/optimization-intelligence-plane/m725-decision-core";
import type {
  M725AdversarialCanaryRow,
  M725BuildCandidateEval,
  M725BuildCandidateKey,
  M725CanaryConfig,
  M725PosteriorModel,
  M725TrainingShapeRow,
  M725VerifiedExperienceReceipt,
} from "../src/lib/optimization-intelligence-plane/m725-experience-store";
import { assertM725Finite } from "../src/lib/optimization-intelligence-plane/m725-gate";
import {
  M725_EXPERIENCE_RECEIPT_REL_PATH,
  M725_TRAINING_EDGE_SPECS,
  M725_TRAINING_SEEDS,
  M725_TRAINING_STANDARD_SEEDS,
} from "../src/lib/optimization-intelligence-plane/m725-protocol";

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r4 = (v: number) => Math.round(v * 10000) / 10000;
const mean = (xs: readonly number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];

function sampleSd(xs: readonly number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) * (x - m), 0) / (xs.length - 1));
}

function ols(xs: readonly number[], ys: readonly number[]): { intercept: number; slope: number; residualStd: number } {
  const n = xs.length;
  if (n < 2) return { intercept: mean(ys), slope: 0, residualStd: 5.0 };
  const mx = mean(xs);
  const my = mean(ys);
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i]! - mx;
    num += dx * (ys[i]! - my);
    den += dx * dx;
  }
  const slope = den > 1e-9 ? num / den : 0;
  const intercept = my - slope * mx;
  const res = ys.map((y, i) => y - (intercept + slope * xs[i]!));
  const residualStd = n > 2 ? Math.sqrt(res.reduce((s, e) => s + e * e, 0) / (n - 2)) : sampleSd(res);
  return { intercept, slope, residualStd };
}

interface TrainShape {
  seed: number;
  label: string;
  isEdgeShape: boolean;
  w: MatrixWorkload;
  bestFreeArm: BaselineArmId;
  bestFreeCand: CandidateSpec;
  bestFreeMs: number;
  naiveCand: CandidateSpec;
  aaNoisePct: number;
}

function fitPosteriorModelFromShapes(
  shapes: readonly { shape: TrainShape; gainPct: number }[],
  minPredictiveSdPct: number,
): Omit<M725PosteriorModel, "losoSummary"> {
  const gains = shapes.map((s) => s.gainPct);
  const gflops = shapes.map((s) => mediumGemmGflops(s.shape.w));
  const freeMs = shapes.map((s) => s.shape.bestFreeMs);
  const freeFit = ols(gflops, freeMs);
  const freeRatios = shapes.map((s, i) => {
    const pred = Math.max(1.0, freeFit.intercept + freeFit.slope * gflops[i]!);
    return Math.max(0.5, Math.min(2.0, s.shape.bestFreeMs / pred));
  });
  const gainFit = ols(freeRatios, gains);
  const rawSd = sampleSd(gains);
  const predSd = Math.max(minPredictiveSdPct, rawSd, gainFit.residualStd);
  const trueLoserCount = gains.filter((g) => g <= 0).length;

  const byBestFreeArm: M725PosteriorModel["byBestFreeArm"] = {};
  for (const arm of FREE_ARMS) {
    const sub = shapes.filter((s) => s.shape.bestFreeArm === arm).map((s) => s.gainPct);
    if (sub.length > 0) {
      byBestFreeArm[arm] = {
        count: sub.length,
        meanGainPct: r2(mean(sub)),
        stdGainPct: r2(sub.length > 1 ? sampleSd(sub) : predSd),
        minGainPct: r2(Math.min(...sub)),
      };
    }
  }

  return {
    trainingCount: shapes.length,
    standardCount: shapes.filter((s) => !s.shape.isEdgeShape).length,
    edgeCount: shapes.filter((s) => s.shape.isEdgeShape).length,
    meanGainPct: r2(mean(gains)),
    medianGainPct: r2(median([...gains])),
    rawSdPct: r2(rawSd),
    predictiveSdPct: r2(predSd),
    minGainPct: r2(Math.min(...gains)),
    maxGainPct: r2(Math.max(...gains)),
    trueLoserCount,
    trueLoserRate: r4(trueLoserCount / Math.max(1, shapes.length)),
    freeInterceptMs: r3(freeFit.intercept),
    freeSlopeMsPerGflop: r3(freeFit.slope),
    gainInterceptPct: r2(gainFit.intercept),
    gainSlopeOnFreeRatio: r2(gainFit.slope),
    residualStdPct: r2(gainFit.residualStd),
    supportBounds: {
      minM: Math.min(...shapes.map((s) => s.shape.w.m)),
      maxM: Math.max(...shapes.map((s) => s.shape.w.m)),
      minN: Math.min(...shapes.map((s) => s.shape.w.n)),
      maxN: Math.max(...shapes.map((s) => s.shape.w.n)),
      minK: Math.min(...shapes.map((s) => s.shape.w.k)),
      maxK: Math.max(...shapes.map((s) => s.shape.w.k)),
    },
    byBestFreeArm,
  };
}

async function main(): Promise<void> {
  const m722Cal = verifyM724ReusedM722Calibration();
  assert.equal(m722Cal.passed, true);
  ensureM711Binaries();
  const host = readM711HostProfile();
  const hostCpuProfile = readM717HostCpuProfile(host);

  const m720Exp = loadM720VerifiedExperience();
  const m721Exp = loadM721VerifiedExperience();
  const m723Exp = loadM723VerifiedExperience();
  const m724Exp = loadM724VerifiedExperience();

  const workRoot = "/tmp/m725-train-" + Date.now();
  const prebuiltDir = path.join(HW_CACHE, "m725-prebuilt");
  const prebuiltRelDir = "hw/m686-intelligence-plane/.cache/m725-prebuilt";
  mkdirSync(workRoot, { recursive: true });
  mkdirSync(prebuiltDir, { recursive: true });

  console.log("[M725 TRAIN] Step 1/4: Building 16 training medium_gemm shapes (12 standard + 4 edge)...");
  const trainShapes: TrainShape[] = [];

  const workloadEntries: { seed: number; label: string; isEdgeShape: boolean; w: MatrixWorkload }[] = [];
  for (const seed of M725_TRAINING_STANDARD_SEEDS) {
    const ws = deriveWorkloads(seed, "train").filter((x): x is MatrixWorkload => x.family === "small_matrix_kernel");
    const w = ws.find((x) => m712RegimeFor(x) === "medium_gemm")!;
    assert.ok(w, "Missing medium_gemm for seed " + seed);
    workloadEntries.push({ seed, label: "std_" + seed, isEdgeShape: false, w });
  }
  for (const edge of M725_TRAINING_EDGE_SPECS) {
    const w: MatrixWorkload = {
      family: "small_matrix_kernel",
      workloadId: "train-gemm-" + edge.seed + "-edge",
      kernelFamily: "batched_gemm",
      m: edge.m,
      n: edge.n,
      k: edge.k,
      batchCount: M691_V2_BUDGETS.matrixBatchMedium,
      inputSeed: edge.seed ^ 0xabc2,
    };
    assert.equal(m712RegimeFor(w), "medium_gemm", "Edge shape must be medium_gemm: " + edge.label);
    workloadEntries.push({ seed: edge.seed, label: edge.label, isEdgeShape: true, w });
  }

  for (const entry of workloadEntries) {
    const wDir = path.join(workRoot, "s-" + entry.seed);
    mkdirSync(wDir, { recursive: true });
    const sSeeds = searchSeedsFor(entry.seed, 3);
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
            workload: entry.w,
            budget: 1,
            seed: s,
            workDir: path.join(wDir, "free-" + arm + "-" + s),
          }),
        );
      }
      const execMs = assertM725Finite(median(recs.map((r) => r.chosen.costMs)), "execMs");
      const lastCand = recs[recs.length - 1]!.chosen.candidate;
      if (arm === "DEFAULTS") naiveCand = lastCand;
      if (execMs < bestExec) {
        bestExec = execMs;
        bestArm = arm;
        bestCand = lastCand;
      }
    }
    const aa = await measureM722Aa(entry.w, path.join(wDir, "aa"), entry.seed + 19);
    trainShapes.push({
      seed: entry.seed,
      label: entry.label,
      isEdgeShape: entry.isEdgeShape,
      w: entry.w,
      bestFreeArm: bestArm,
      bestFreeCand: bestCand!,
      bestFreeMs: r3(bestExec),
      naiveCand: naiveCand!,
      aaNoisePct: r2(aa.noiseFloorPct),
    });
    console.log(
      "  [SHAPE] " + entry.label + " (" + entry.w.m + "x" + entry.w.n + "x" + entry.w.k + ") bestFree=" + bestArm + "(" + r2(bestExec) + "ms) aa=" + r2(aa.noiseFloorPct) + "%",
    );
  }

  console.log("[M725 TRAIN] Step 2/4: Benchmarking M723_O1_PLUS vs M724_MIN_O1_PLUS (5 fresh compiles + live artifact + paired diffs)...");
  const benchCompile = (key: M725BuildCandidateKey): { samples: number[]; livePath: string; liveMs: number; flags: readonly string[] } => {
    const samples: number[] = [];
    for (let i = 0; i < 5; i++) {
      const tmpBin = path.join(workRoot, "cmp-" + key + "-" + i);
      const c =
        key === "M723_O1_PLUS"
          ? compileM723MediumGemmBinary({
              variantMacro: "M723_VARIANT_MR4_NV23_KU1",
              compileProfile: "O1_PLUS",
              outBinPath: tmpBin,
              host,
            })
          : compileM724MediumGemmBinary({
              buildProfile: "MIN_O1_PLUS",
              outBinPath: tmpBin,
              host,
            });
      samples.push(r3(c.compileAndLinkMs));
    }
    const liveBinName =
      key === "M723_O1_PLUS"
        ? "matrix_trial_m725_prebuilt_medium_gemm_sy_m723_mr4_ku1_o1_plus"
        : "matrix_trial_m725_prebuilt_medium_gemm_sy_m724_mr4_ku1_min_o1_plus";
    const livePath = path.join(prebuiltDir, liveBinName);
    const live =
      key === "M723_O1_PLUS"
        ? compileM723MediumGemmBinary({
            variantMacro: "M723_VARIANT_MR4_NV23_KU1",
            compileProfile: "O1_PLUS",
            outBinPath: livePath,
            host,
          })
        : compileM724MediumGemmBinary({
            buildProfile: "MIN_O1_PLUS",
            outBinPath: livePath,
            host,
          });
    return { samples, livePath, liveMs: r3(live.compileAndLinkMs), flags: live.compileFlags };
  };

  const c723 = benchCompile("M723_O1_PLUS");
  const c724 = benchCompile("M724_MIN_O1_PLUS");
  console.log("  M723_O1_PLUS: median=" + r2(median([...c723.samples])) + "ms live=" + c723.liveMs + "ms samples=" + JSON.stringify(c723.samples));
  console.log("  M724_MIN_O1_PLUS: median=" + r2(median([...c724.samples])) + "ms live=" + c724.liveMs + "ms samples=" + JSON.stringify(c724.samples));

  const cand723 = m720CandidateSpec("sy_m723_mr4_ku1", c723.livePath);
  const cand724 = m720CandidateSpec("sy_m724_mr4_ku1", c724.livePath);

  const evalCandidate = async (
    key: M725BuildCandidateKey,
    cand: CandidateSpec,
    compiled: ReturnType<typeof benchCompile>,
  ): Promise<{
    evalRec: M725BuildCandidateEval;
    perShape: { diffMs: number; deltaPct: number; gainPct: number; bitExact: boolean }[];
  }> => {
    const perShape: { diffMs: number; deltaPct: number; gainPct: number; bitExact: boolean }[] = [];
    for (const s of trainShapes) {
      const pairs = await measureM722InterleavedPairs({
        workload: s.w,
        freeCandidate: s.bestFreeCand,
        shiyanCandidate: cand,
        blocks: 12,
        seed: s.seed + (key === "M723_O1_PLUS" ? 301 : 401),
        workDir: path.join(workRoot, "eval-" + key + "-" + s.seed),
        tag: key.toLowerCase(),
      });
      const diffMs = assertM725Finite(median([...pairs.pairedDiffs]), "diffMs");
      const freeMed = assertM725Finite(median([...pairs.freeExecMs]), "freeMed");
      const deltaPct = assertM725Finite(r2((-diffMs / Math.max(0.1, freeMed)) * 100), "deltaPct");
      perShape.push({ diffMs: r3(diffMs), deltaPct, gainPct: r2(-deltaPct), bitExact: pairs.allAnswerPassed });
    }
    const meanDiffMs = r3(mean(perShape.map((p) => p.diffMs)));
    const meanDeltaPct = r2(mean(perShape.map((p) => p.deltaPct)));
    const medDeltaPct = r2(median(perShape.map((p) => p.deltaPct)));
    const worstDeltaPct = r2(Math.max(...perShape.map((p) => p.deltaPct)));
    const meanNet100Ms = r1(100 * meanDiffMs - compiled.liveMs);
    return {
      evalRec: {
        key,
        candidateId: cand.candidateId,
        buildProfile: key === "M723_O1_PLUS" ? "O1_PLUS" : "MIN_O1_PLUS",
        compileSamplesMs: compiled.samples,
        medianCompileMs: r2(median([...compiled.samples])),
        liveBilledBuildMs: compiled.liveMs,
        meanPairedDiffMs: meanDiffMs,
        meanPairedDeltaPct: meanDeltaPct,
        medianPairedDeltaPct: medDeltaPct,
        worstPairedDeltaPct: worstDeltaPct,
        meanFullBuildNet100Ms: meanNet100Ms,
        allBitExact: perShape.every((p) => p.bitExact),
      },
      perShape,
    };
  };

  const ev723 = await evalCandidate("M723_O1_PLUS", cand723, c723);
  const ev724 = await evalCandidate("M724_MIN_O1_PLUS", cand724, c724);
  console.log("  [EVAL M723_O1_PLUS] net100=" + ev723.evalRec.meanFullBuildNet100Ms + "ms delta=" + ev723.evalRec.meanPairedDeltaPct + "% liveBuild=" + ev723.evalRec.liveBilledBuildMs + "ms");
  console.log("  [EVAL M724_MIN_O1_PLUS] net100=" + ev724.evalRec.meanFullBuildNet100Ms + "ms delta=" + ev724.evalRec.meanPairedDeltaPct + "% liveBuild=" + ev724.evalRec.liveBilledBuildMs + "ms");

  const use724 = ev724.evalRec.allBitExact && ev724.evalRec.meanFullBuildNet100Ms >= ev723.evalRec.meanFullBuildNet100Ms;
  const selectedBuildKey: M725BuildCandidateKey = use724 ? "M724_MIN_O1_PLUS" : "M723_O1_PLUS";
  const selectedCompiled = use724 ? c724 : c723;
  const selectedPerShape = use724 ? ev724.perShape : ev723.perShape;
  const selectedCand = use724 ? cand724 : cand723;

  const { sha256: binSha, bytes: binBytes } = sha256FileBytes(selectedCompiled.livePath);
  const amort = M720_BILLING.amortizationWorkloadsPerClass;
  const selectedMediumGemmArtifact: M720PrebuiltArtifactEntry = {
    specialistClass: "medium_gemm",
    variantId: use724 ? "sy_m724_mr4_ku1" : "sy_m723_mr4_ku1",
    variantMacro: use724 ? "M724_MIN_MR4_KU1_MIN_O1_PLUS" : "M723_VARIANT_MR4_NV23_KU1",
    compileProfile: (use724 ? "MIN_O1_PLUS" : "O1_PLUS") as unknown as M720CompileProfileId,
    compileFlags: selectedCompiled.flags,
    binaryRelPath: path.posix.join(prebuiltRelDir, path.basename(selectedCompiled.livePath)),
    binarySha256: binSha,
    binaryBytes: binBytes,
    sourceRelPath: use724 ? M724_MEDIUM_GEMM_SRC_REL_PATH : M723_MEDIUM_GEMM_SRC_REL_PATH,
    sourceSha256: use724 ? m724MediumGemmSourceSha() : m723MediumGemmSourceSha(),
    buildMs: selectedCompiled.liveMs,
    amortizedBuildMs: r2(selectedCompiled.liveMs / amort),
    amortizationWorkloadsPerClass: amort,
  };

  const byClass = {
    ...m720Exp.prebuiltManifest.byClass,
    medium_gemm: selectedMediumGemmArtifact,
  };
  const totalBuildMs = r3(byClass.small_gemm.buildMs + byClass.medium_gemm.buildMs + byClass.fused.buildMs);
  const refTotal = m720Exp.prebuiltManifest.m718ReferenceTotalBuildMs;
  const manifestBody = {
    hostCpuProfile,
    amortizationWorkloadsPerClass: amort,
    byClass,
    totalBuildMs,
    m718ReferenceTotalBuildMs: refTotal,
    buildReductionVsM718Ms: r3(refTotal - totalBuildMs),
    buildReductionVsM718Pct: r2(((refTotal - totalBuildMs) / Math.max(0.1, refTotal)) * 100),
  };
  const prebuiltManifest: M720PrebuiltArtifactManifest = {
    ...manifestBody,
    manifestSha256: sha256Canonical(manifestBody),
  };

  console.log("[M725 TRAIN] Step 3/4: Fitting posterior model & running 16-fold LOSO...");
  const canaryConfig: M725CanaryConfig = {
    directDeployMinProbBeatFree: 0.985,
    directDeployMinProbBeatPayback: 0.90,
    directDeployMinZOverGuard: 1.5,
    preProbeSkipMaxProb: 0.25,
    canaryFastPassGainPct: 6.0,
    canaryInstantAbortRegPct: 3.0,
    canaryConfirmMinGainPct: 4.0,
    minPredictiveSdPct: 3.5,
  };

  const pairedRecords = trainShapes.map((shape, idx) => ({
    shape,
    gainPct: selectedPerShape[idx]!.gainPct,
    diffMs: selectedPerShape[idx]!.diffMs,
    deltaPct: selectedPerShape[idx]!.deltaPct,
  }));

  const fullFitBase = fitPosteriorModelFromShapes(pairedRecords, canaryConfig.minPredictiveSdPct);

  // 16-fold LOSO
  const absErrs: number[] = [];
  const sqErrs: number[] = [];
  let directDeployCount = 0;
  let probePathCount = 0;
  let preProbeSkipCount = 0;
  let falseDirectDeployCount = 0;
  const expZList: number[] = [];
  const guardList: number[] = [];
  const ratioList: number[] = [];
  const realizedZList: number[] = [];
  const trainingShapeRows: M725TrainingShapeRow[] = [];

  for (let i = 0; i < pairedRecords.length; i++) {
    const held = pairedRecords[i]!;
    const others = pairedRecords.filter((_, j) => j !== i);
    const foldBase = fitPosteriorModelFromShapes(others, canaryConfig.minPredictiveSdPct);
    const foldModel: M725PosteriorModel = {
      ...foldBase,
      // Keep full medium_gemm cube support for edge-shape LOSO evaluation
      supportBounds: fullFitBase.supportBounds,
      losoSummary: {
        folds: 0,
        meanAbsErrorPct: 0,
        rmsePct: 0,
        directDeployCount: 0,
        probePathCount: 0,
        preProbeSkipCount: 0,
        falseDirectDeployCount: 0,
        trueWinnerDirectDeployRate: 0,
        meanExpectedFullBuildZ100Ms: 0,
        meanEstimatedGuard100Ms: 0,
        minExpectedZOverGuardRatio: 0,
        meanRealizedFullBuildZ100Ms: 0,
      },
    };
    const ev = evaluateM725Posterior({
      workload: held.shape.w,
      bestFreeArm: held.shape.bestFreeArm,
      measuredBestFreeCoreMs: held.shape.bestFreeMs,
      buildMs: selectedMediumGemmArtifact.buildMs,
      noiseFloorPct: held.shape.aaNoisePct,
      posteriorModel: foldModel,
      canaryConfig,
    });
    const err = held.gainPct - ev.muHatPct;
    absErrs.push(Math.abs(err));
    sqErrs.push(err * err);
    if (ev.route === "DIRECT_DEPLOY_NO_PROBE") {
      directDeployCount++;
      if (held.gainPct <= 0) falseDirectDeployCount++;
    } else if (ev.route === "PROBE_PATH") {
      probePathCount++;
    } else {
      preProbeSkipCount++;
    }
    expZList.push(ev.expectedFullBuildZ100Ms);
    guardList.push(ev.estimatedGuard100Ms);
    ratioList.push(ev.expectedZOverGuard);
    const realizedZ = 100 * held.diffMs - selectedMediumGemmArtifact.buildMs - 0.8 - held.shape.bestFreeMs * 1.85;
    realizedZList.push(realizedZ);

    trainingShapeRows.push({
      seed: held.shape.seed,
      label: held.shape.label,
      isEdgeShape: held.shape.isEdgeShape,
      dims: { batch: held.shape.w.batchCount, m: held.shape.w.m, n: held.shape.w.n, k: held.shape.w.k },
      bestFreeArm: held.shape.bestFreeArm,
      bestFreeMs: held.shape.bestFreeMs,
      aaNoisePct: held.shape.aaNoisePct,
      selectedPairedDiffMs: held.diffMs,
      selectedPairedDeltaPct: held.deltaPct,
      losoMuHatPct: ev.muHatPct,
      losoSigmaHatPct: ev.sigmaHatPct,
      losoProbBeatFree: ev.probBeatFree,
      losoProbBeatPayback: ev.probBeatPayback,
      losoRoute: ev.route,
      expectedFullBuildZ100Ms: ev.expectedFullBuildZ100Ms,
      estimatedGuard100Ms: ev.estimatedGuard100Ms,
    });
  }

  const trueWinners = pairedRecords.filter((r) => r.gainPct > 0).length;
  const posteriorModel: M725PosteriorModel = {
    ...fullFitBase,
    losoSummary: {
      folds: pairedRecords.length,
      meanAbsErrorPct: r2(mean(absErrs)),
      rmsePct: r2(Math.sqrt(mean(sqErrs))),
      directDeployCount,
      probePathCount,
      preProbeSkipCount,
      falseDirectDeployCount,
      trueWinnerDirectDeployRate: r4(directDeployCount / Math.max(1, trueWinners)),
      meanExpectedFullBuildZ100Ms: r1(mean(expZList)),
      meanEstimatedGuard100Ms: r1(mean(guardList)),
      minExpectedZOverGuardRatio: r2(Math.min(...ratioList)),
      meanRealizedFullBuildZ100Ms: r1(mean(realizedZList)),
    },
  };

  console.log(
    "  [LOSO] folds=" + posteriorModel.losoSummary.folds +
      " trueLoser=" + posteriorModel.trueLoserCount + "/" + posteriorModel.trainingCount +
      " directDeploy=" + directDeployCount + "/" + pairedRecords.length +
      " falseDirect=" + falseDirectDeployCount +
      " meanExpZ100=" + posteriorModel.losoSummary.meanExpectedFullBuildZ100Ms + "ms" +
      " vs meanGuard=" + posteriorModel.losoSummary.meanEstimatedGuard100Ms + "ms",
  );

  console.log("[M725 TRAIN] Step 4/4: Validating cheap billed canary on positive (16), adversarial slower (8), adversarial null (8)...");
  const advRows: M725AdversarialCanaryRow[] = [];

  // Positive specialist on all 16 shapes
  for (let i = 0; i < pairedRecords.length; i++) {
    const rec = pairedRecords[i]!;
    const c = await runM725BilledCanary({
      workload: rec.shape.w,
      candidate: selectedCand,
      bestFreeCandidate: rec.shape.bestFreeCand,
      measuredBestFreeCoreMs: rec.shape.bestFreeMs,
      config: canaryConfig,
      workDir: path.join(workRoot, "canary-pos-" + rec.shape.seed),
      tag: "pos-" + i,
    });
    const realized100ExecRegPct = c.deployed
      ? rec.deltaPct
      : r2(((c.canaryJobsCand * (rec.deltaPct / 100) + c.canaryJobsFree) / 100) * 100);
    advRows.push({
      seed: rec.shape.seed,
      workloadId: rec.shape.w.workloadId,
      regime: "medium_gemm",
      adversarialKind: "POSITIVE_SPECIALIST",
      canaryVerdict: c.verdict,
      deployed: c.deployed,
      canaryJobsCand: c.canaryJobsCand,
      canaryJobsFree: c.canaryJobsFree,
      billedCanaryCoreMs: c.billedCanaryCoreMs,
      truePairedDeltaPct: rec.deltaPct,
      realized100ExecRegressionPct: realized100ExecRegPct,
    });
  }

  // Adversarial slower (naive) and adversarial null (bestFree) on first 8 shapes
  for (let i = 0; i < 8; i++) {
    const rec = pairedRecords[i]!;
    // Measure true paired delta of naive vs bestFree (6 blocks)
    const naivePairs = await measureM722InterleavedPairs({
      workload: rec.shape.w,
      freeCandidate: rec.shape.bestFreeCand,
      shiyanCandidate: rec.shape.naiveCand,
      blocks: 6,
      seed: rec.shape.seed + 701,
      workDir: path.join(workRoot, "adv-naive-true-" + rec.shape.seed),
      tag: "advnaive",
    });
    const naiveDiff = median([...naivePairs.pairedDiffs]);
    const naiveFree = median([...naivePairs.freeExecMs]);
    const naiveTrueDeltaPct = r2((-naiveDiff / Math.max(0.1, naiveFree)) * 100);

    const cSlow = await runM725BilledCanary({
      workload: rec.shape.w,
      candidate: rec.shape.naiveCand,
      bestFreeCandidate: rec.shape.bestFreeCand,
      measuredBestFreeCoreMs: rec.shape.bestFreeMs,
      config: canaryConfig,
      workDir: path.join(workRoot, "canary-slow-" + rec.shape.seed),
      tag: "slow-" + i,
    });
    const slowRealizedRegPct = cSlow.deployed
      ? naiveTrueDeltaPct
      : r2(((cSlow.canaryJobsCand * (naiveTrueDeltaPct / 100) + cSlow.canaryJobsFree) / 100) * 100);
    advRows.push({
      seed: rec.shape.seed,
      workloadId: rec.shape.w.workloadId,
      regime: "medium_gemm",
      adversarialKind: "ADVERSARIAL_SLOWER_NAIVE",
      canaryVerdict: cSlow.verdict,
      deployed: cSlow.deployed,
      canaryJobsCand: cSlow.canaryJobsCand,
      canaryJobsFree: cSlow.canaryJobsFree,
      billedCanaryCoreMs: cSlow.billedCanaryCoreMs,
      truePairedDeltaPct: naiveTrueDeltaPct,
      realized100ExecRegressionPct: slowRealizedRegPct,
    });

    const cNull = await runM725BilledCanary({
      workload: rec.shape.w,
      candidate: rec.shape.bestFreeCand,
      bestFreeCandidate: rec.shape.bestFreeCand,
      measuredBestFreeCoreMs: rec.shape.bestFreeMs,
      config: canaryConfig,
      workDir: path.join(workRoot, "canary-null-" + rec.shape.seed),
      tag: "null-" + i,
    });
    const nullRealizedRegPct = cNull.deployed
      ? 0.0
      : r2((cNull.canaryJobsFree / 100) * 100);
    advRows.push({
      seed: rec.shape.seed,
      workloadId: rec.shape.w.workloadId,
      regime: "medium_gemm",
      adversarialKind: "ADVERSARIAL_NULL_BEST_FREE",
      canaryVerdict: cNull.verdict,
      deployed: cNull.deployed,
      canaryJobsCand: cNull.canaryJobsCand,
      canaryJobsFree: cNull.canaryJobsFree,
      billedCanaryCoreMs: cNull.billedCanaryCoreMs,
      truePairedDeltaPct: 0.0,
      realized100ExecRegressionPct: nullRealizedRegPct,
    });
  }

  const posRows = advRows.filter((r) => r.adversarialKind === "POSITIVE_SPECIALIST");
  const slowRows = advRows.filter((r) => r.adversarialKind === "ADVERSARIAL_SLOWER_NAIVE");
  const nullRows = advRows.filter((r) => r.adversarialKind === "ADVERSARIAL_NULL_BEST_FREE");

  const slowWorst = r2(Math.max(...slowRows.map((r) => r.realized100ExecRegressionPct)));
  const nullWorst = r2(Math.max(...nullRows.map((r) => r.realized100ExecRegressionPct)));
  const overallAdvWorst = r2(Math.max(slowWorst, nullWorst));

  const adversarialCanaryValidation = {
    positiveTotal: posRows.length,
    positivePassFast: posRows.filter((r) => r.canaryVerdict === "CANARY_PASS_FAST").length,
    positivePassConfirm: posRows.filter((r) => r.canaryVerdict === "CANARY_PASS_CONFIRM").length,
    positiveFalseAborts: posRows.filter((r) => !r.deployed).length,
    positiveMeanCanaryMs: r2(mean(posRows.map((r) => r.billedCanaryCoreMs))),
    adversarialSlowerTotal: slowRows.length,
    adversarialSlowerCaught: slowRows.filter((r) => !r.deployed).length,
    adversarialSlowerWorstRealized100RegPct: slowWorst,
    adversarialNullTotal: nullRows.length,
    adversarialNullCaught: nullRows.filter((r) => !r.deployed).length,
    adversarialNullWorstRealized100RegPct: nullWorst,
    overallWorstAdversarialRealized100RegPct: overallAdvWorst,
    safetyGatePassedLe5Pct: overallAdvWorst <= 5.0,
    rows: advRows,
  };

  console.log(
    "  [CANARY] pos=" + adversarialCanaryValidation.positivePassFast + " fast / " +
      adversarialCanaryValidation.positivePassConfirm + " confirm / " +
      adversarialCanaryValidation.positiveFalseAborts + " falseAbort, meanCost=" +
      adversarialCanaryValidation.positiveMeanCanaryMs + "ms | " +
      "advSlow caught=" + adversarialCanaryValidation.adversarialSlowerCaught + "/" + adversarialCanaryValidation.adversarialSlowerTotal +
      " worst100Reg=" + slowWorst + "% | " +
      "advNull caught=" + adversarialCanaryValidation.adversarialNullCaught + "/" + adversarialCanaryValidation.adversarialNullTotal +
      " worst100Reg=" + nullWorst + "%",
  );

  assert.equal(adversarialCanaryValidation.safetyGatePassedLe5Pct, true, "Canary safety gate failed (>5% realized regression)");

  const receiptBody: Omit<M725VerifiedExperienceReceipt, "receiptSha256"> = {
    milestone: "M725",
    kind: "M725_VERIFIED_EXPERIENCE",
    createdAtUtc: new Date().toISOString(),
    trainingSeeds: M725_TRAINING_SEEDS,
    reusedM720ExperienceReceiptSha256: m720Exp.receiptSha256,
    reusedM721ExperienceReceiptSha256: m721Exp.receiptSha256,
    reusedM723ExperienceReceiptSha256: m723Exp.receiptSha256,
    reusedM724ExperienceReceiptSha256: m724Exp.receiptSha256,
    buildCandidateEvaluations: [ev723.evalRec, ev724.evalRec],
    selectedBuildKey,
    selectedMediumGemmArtifact,
    prebuiltManifest,
    posteriorModel,
    canaryConfig,
    fallbackProbeConfig: m724Exp.selectedProbeConfig,
    classPriors: m721Exp.classPriors,
    adversarialCanaryValidation,
    trainingShapeRows,
  };
  const receipt: M725VerifiedExperienceReceipt = {
    ...receiptBody,
    receiptSha256: sha256Canonical(receiptBody),
  };

  writeFileSync(
    path.join(process.cwd(), M725_EXPERIENCE_RECEIPT_REL_PATH),
    JSON.stringify(receipt, null, 2) + "\n",
    "utf8",
  );
  rmSync(workRoot, { recursive: true, force: true });
  console.log("WROTE", M725_EXPERIENCE_RECEIPT_REL_PATH, "selected=" + selectedBuildKey, "sha256=" + receipt.receiptSha256);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
