/**
 * M726 Training-Only Experience Builder, 16-Shape LOSO & Adversarial Multi-Job Monitor Validation (CPU_LIVE):
 *  - Strictly on 16 training medium_gemm shapes:
 *      * 12 standard seeds: 72600101..72600112
 *      * 4 edge shapes: 72600201..72600204
 *  - Compares M723 (sy_m723_mr4_ku1 O1_PLUS) vs M724 (sy_m724_mr4_ku1 MIN_O1_PLUS) with 5 fresh compiles each
 *    + 1 live artifact compile into .cache/m726-prebuilt/ + 12-block PAIRED m722-engine diffs.
 *  - Fits posterior model with 16-fold LOSO.
 *  - Validates the 100%-billed Multi-Job Sequential Monitor (maxK=4, 2 counterbalanced cycles) on:
 *      * 16 POSITIVE_SPECIALIST kernels (all 16 shapes)
 *      * 8 ADVERSARIAL_MODEST_SLOWER kernels (compiled bit-exact C wrapper targeting +7.5% slowdown, measured live)
 *      * 8 ADVERSARIAL_LARGE_SLOWER kernels (naive or +20% bit-exact wrapper when DEFAULTS is best-free, measured live)
 *      * 8 ADVERSARIAL_NULL_BEST_FREE kernels (exact bestFreeCand)
 *  - Persists ALL 40 per-row verdicts to m726-training-safety.json BEFORE asserting safetyGatePassedLe5Pct.
 *  - Safety bar (unchanged; M725 realized-regression formula):
 *      * Adversarial slower worst realized 100-job regression <= 5.0%
 *      * Adversarial null worst realized 100-job regression <= 5.0%
 *      * Positive false-fallback rate <= 12.5%
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { median } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { HW_CACHE } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { M691_V2_BUDGETS } from "../src/lib/optimization-intelligence-plane/m691-v2-protocol";
import { deriveWorkloads, searchSeedsFor } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { runM711BaselineArm } from "../src/lib/optimization-intelligence-plane/m711-engine";
import { ensureM711Binaries, m711BinaryForBackend, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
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
import { mediumGemmGflops } from "../src/lib/optimization-intelligence-plane/m725-decision-core";
import {
  evaluateM726Posterior,
  runM726BilledSequentialMonitor,
} from "../src/lib/optimization-intelligence-plane/m726-decision-core";
import {
  M726_DEFAULT_MONITOR_CONFIG,
  type M726AdversarialMonitorRow,
  type M726BuildCandidateEval,
  type M726BuildCandidateKey,
  type M726PosteriorModel,
  type M726TrainingShapeRow,
  type M726VerifiedExperienceReceipt,
} from "../src/lib/optimization-intelligence-plane/m726-experience-store";
import { assertM726Finite } from "../src/lib/optimization-intelligence-plane/m726-gate";
import {
  M726_EXPERIENCE_RECEIPT_REL_PATH,
  M726_HONESTY_LABELS,
  M726_SAFETY_BAR,
  M726_TRAINING_EDGE_SPECS,
  M726_TRAINING_SEEDS,
  M726_TRAINING_STANDARD_SEEDS,
  M726_TRAINING_SAFETY_RECEIPT_REL_PATH,
} from "../src/lib/optimization-intelligence-plane/m726-protocol";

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

function compileAdversarialSlowWrapper(input: {
  readonly targetCand: CandidateSpec;
  readonly spinUs: number;
  readonly outBinPath: string;
  readonly srcPath: string;
}): CandidateSpec {
  const targetBackend = String(input.targetCand.payload.backend ?? "naive");
  const targetBin = input.targetCand.payload.binaryPath
    ? String(input.targetCand.payload.binaryPath)
    : m711BinaryForBackend(targetBackend);
  const cLines = [
    "#define _POSIX_C_SOURCE 200809L",
    "#include <stdio.h>",
    "#include <stdlib.h>",
    "#include <sys/types.h>",
    "#include <sys/wait.h>",
    "#include <time.h>",
    "#include <unistd.h>",
    "",
    "static long long mono_ns(void) {",
    "  struct timespec ts;",
    "  clock_gettime(CLOCK_MONOTONIC, &ts);",
    "  return (long long)ts.tv_sec * 1000000000LL + (long long)ts.tv_nsec;",
    "}",
    "",
    "int main(int argc, char **argv) {",
    "  char **cargv = (char **)malloc((size_t)(argc + 1) * sizeof(char *));",
    "  if (!cargv) return 2;",
    "  cargv[0] = (char *)TARGET_BIN;",
    "  if (argc > 1) cargv[1] = (char *)TARGET_BACKEND;",
    "  for (int i = 2; i < argc; i++) cargv[i] = argv[i];",
    "  cargv[argc] = NULL;",
    "  pid_t pid = fork();",
    "  if (pid < 0) { free(cargv); return 3; }",
    "  if (pid == 0) {",
    "    execv(TARGET_BIN, cargv);",
    "    _exit(127);",
    "  }",
    "  int status = 0;",
    "  if (waitpid(pid, &status, 0) < 0) { free(cargv); return 4; }",
    "  free(cargv);",
    "  if (!WIFEXITED(status) || WEXITSTATUS(status) != 0) return 5;",
    "  long long target_ns = mono_ns() + (long long)SPIN_US * 1000LL;",
    "  volatile unsigned long long sink = 0;",
    "  while (mono_ns() < target_ns) { sink++; }",
    "  (void)sink;",
    "  return 0;",
    "}",
    "",
  ];
  writeFileSync(input.srcPath, cLines.join("\n"), "utf8");
  execFileSync(
    "cc",
    [
      "-O1",
      "-DTARGET_BIN=" + JSON.stringify(targetBin),
      "-DTARGET_BACKEND=" + JSON.stringify(targetBackend),
      "-DSPIN_US=" + String(Math.max(100, Math.round(input.spinUs))),
      input.srcPath,
      "-o",
      input.outBinPath,
    ],
    { stdio: "pipe" },
  );
  return m720CandidateSpec("adv_slow_" + Math.round(input.spinUs) + "us", input.outBinPath);
}

function fitPosteriorModelFromShapes(
  shapes: readonly { shape: TrainShape; gainPct: number }[],
  minPredictiveSdPct: number,
): Omit<M726PosteriorModel, "losoSummary"> {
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

  const byBestFreeArm: M726PosteriorModel["byBestFreeArm"] = {};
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
    gainInterceptPct: r3(gainFit.intercept),
    gainSlopeOnFreeRatio: r3(gainFit.slope),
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

function makeEdgeWorkload(spec: (typeof M726_TRAINING_EDGE_SPECS)[number]): MatrixWorkload {
  const base = deriveWorkloads(spec.seed, "train").find(
    (x): x is MatrixWorkload => x.family === "small_matrix_kernel" && m712RegimeFor(x) === "medium_gemm",
  );
  assert.ok(base, "Missing base medium_gemm for edge seed " + spec.seed);
  return {
    ...base,
    workloadId: "m726_" + spec.label + "_" + spec.seed,
    m: spec.m,
    n: spec.n,
    k: spec.k,
    batchCount: M691_V2_BUDGETS.matrixBatchMedium,
  };
}

async function main(): Promise<void> {
  const m722Cal = verifyM724ReusedM722Calibration();
  assert.equal(m722Cal.passed, true);

  const m720Exp = loadM720VerifiedExperience();
  const m721Exp = loadM721VerifiedExperience();
  const m723Exp = loadM723VerifiedExperience();
  const m724Exp = loadM724VerifiedExperience();

  ensureM711Binaries();
  const host = readM711HostProfile();
  const hostCpuProfile = readM717HostCpuProfile();

  const prebuiltDir = path.join(HW_CACHE, "m726-prebuilt");
  const prebuiltRelDir = "hw/m686-intelligence-plane/.cache/m726-prebuilt";
  mkdirSync(prebuiltDir, { recursive: true });
  const workRoot = "/tmp/m726-train-" + Date.now();
  mkdirSync(workRoot, { recursive: true });

  console.log("[M726 TRAIN] Step 1/4: Measuring best-free & A/A on 16 medium_gemm training shapes (12 standard + 4 edge)...");
  const workloadEntries: { seed: number; label: string; isEdgeShape: boolean; w: MatrixWorkload }[] = [];
  for (const seed of M726_TRAINING_STANDARD_SEEDS) {
    const w = deriveWorkloads(seed, "train").find(
      (x): x is MatrixWorkload => x.family === "small_matrix_kernel" && m712RegimeFor(x) === "medium_gemm",
    );
    assert.ok(w, "Missing medium_gemm workload for seed " + seed);
    workloadEntries.push({ seed, label: "std_" + seed, isEdgeShape: false, w });
  }
  for (const es of M726_TRAINING_EDGE_SPECS) {
    workloadEntries.push({ seed: es.seed, label: es.label, isEdgeShape: true, w: makeEdgeWorkload(es) });
  }

  const trainShapes: TrainShape[] = [];
  for (const entry of workloadEntries) {
    const wDir = path.join(workRoot, "shape-" + entry.seed);
    mkdirSync(wDir, { recursive: true });
    const sSeeds = searchSeedsFor(entry.seed, 3);
    let bestArm: BaselineArmId = "DEFAULTS";
    let bestExec = Number.POSITIVE_INFINITY;
    let bestCand: CandidateSpec | null = null;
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
      const execMs = assertM726Finite(median(recs.map((r) => r.chosen.costMs)), "execMs");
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

  console.log("[M726 TRAIN] Step 2/4: Benchmarking M723_O1_PLUS vs M724_MIN_O1_PLUS (5 fresh compiles + live artifact + paired diffs)...");
  const benchCompile = (key: M726BuildCandidateKey): { samples: number[]; livePath: string; liveMs: number; flags: readonly string[] } => {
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
        ? "matrix_trial_m726_prebuilt_medium_gemm_sy_m723_mr4_ku1_o1_plus"
        : "matrix_trial_m726_prebuilt_medium_gemm_sy_m724_mr4_ku1_min_o1_plus";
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
  console.log("  M723_O1_PLUS: median=" + r2(median([...c723.samples])) + "ms live=" + c723.liveMs + "ms");
  console.log("  M724_MIN_O1_PLUS: median=" + r2(median([...c724.samples])) + "ms live=" + c724.liveMs + "ms");

  const cand723 = m720CandidateSpec("sy_m723_mr4_ku1", c723.livePath);
  const cand724 = m720CandidateSpec("sy_m724_mr4_ku1", c724.livePath);

  const evalCandidate = async (
    key: M726BuildCandidateKey,
    cand: CandidateSpec,
    compiled: ReturnType<typeof benchCompile>,
  ): Promise<{
    evalRec: M726BuildCandidateEval;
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
      const diffMs = assertM726Finite(median([...pairs.pairedDiffs]), "diffMs");
      const freeMed = assertM726Finite(median([...pairs.freeExecMs]), "freeMed");
      const deltaPct = assertM726Finite(r2((-diffMs / Math.max(0.1, freeMed)) * 100), "deltaPct");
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
  const selectedBuildKey: M726BuildCandidateKey = use724 ? "M724_MIN_O1_PLUS" : "M723_O1_PLUS";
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

  console.log("[M726 TRAIN] Step 3/4: Fitting posterior model & running 16-fold LOSO...");
  const monitorConfig = M726_DEFAULT_MONITOR_CONFIG;

  const pairedRecords = trainShapes.map((shape, idx) => ({
    shape,
    gainPct: selectedPerShape[idx]!.gainPct,
    diffMs: selectedPerShape[idx]!.diffMs,
    deltaPct: selectedPerShape[idx]!.deltaPct,
  }));

  const fullFitBase = fitPosteriorModelFromShapes(pairedRecords, monitorConfig.minPredictiveSdPct);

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
  const trainingShapeRows: M726TrainingShapeRow[] = [];

  for (let i = 0; i < pairedRecords.length; i++) {
    const held = pairedRecords[i]!;
    const others = pairedRecords.filter((_, j) => j !== i);
    const foldBase = fitPosteriorModelFromShapes(others, monitorConfig.minPredictiveSdPct);
    const foldModel: M726PosteriorModel = {
      ...foldBase,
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
    const ev = evaluateM726Posterior({
      workload: held.shape.w,
      bestFreeArm: held.shape.bestFreeArm,
      measuredBestFreeCoreMs: held.shape.bestFreeMs,
      buildMs: selectedMediumGemmArtifact.buildMs,
      noiseFloorPct: held.shape.aaNoisePct,
      posteriorModel: foldModel,
      monitorConfig,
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
    const estMonMs = 2 * held.shape.bestFreeMs * (2 - Math.max(0, held.gainPct) / 100);
    realizedZList.push(100 * held.diffMs - selectedMediumGemmArtifact.buildMs - 0.8 - estMonMs);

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
  const posteriorModel: M726PosteriorModel = {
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

  console.log("[M726 TRAIN] Step 4/4: Validating Multi-Job Sequential Monitor on 16 positive, 8 modest-slow (+5..10%), 8 large-slow, 8 null...");
  const advRows: M726AdversarialMonitorRow[] = [];

  const pushRow = (
    shape: TrainShape,
    kernelType: M726AdversarialMonitorRow["kernelType"],
    truePairedDeltaPct: number,
    mon: Awaited<ReturnType<typeof runM726BilledSequentialMonitor>>,
  ) => {
    const m725Reg = mon.deployed
      ? r2(truePairedDeltaPct)
      : r2(((mon.monitorJobsCand * (truePairedDeltaPct / 100) + mon.monitorJobsFree) / 100) * 100);
    const candOnlyReg = mon.deployed
      ? r2(truePairedDeltaPct)
      : r2((mon.monitorJobsCand * truePairedDeltaPct) / 100);
    advRows.push({
      seed: shape.seed,
      workloadId: shape.w.workloadId,
      regime: "medium_gemm",
      bestFreeArm: shape.bestFreeArm,
      kernelType,
      truePairedDeltaPct: r2(truePairedDeltaPct),
      monitorVerdict: mon.verdict,
      deployed: mon.deployed,
      fallbackAtJob: mon.fallbackAtJob,
      monitorJobsCand: mon.monitorJobsCand,
      monitorJobsFree: mon.monitorJobsFree,
      billedMonitorCoreMs: mon.billedMonitorCoreMs,
      pairGainsPct: mon.pairGainsPct,
      cycle1MeanClippedPct: mon.cycle1MeanClippedPct,
      cycle1MinClippedPct: mon.cycle1MinClippedPct,
      cycle1Llr: mon.cycle1Llr,
      finalLlr: mon.finalLlr,
      finalMedianClippedPct: mon.finalMedianClippedPct,
      m725Realized100RegressionPct: m725Reg,
      candOnlyRealized100RegressionPct: candOnlyReg,
    });
  };

  // 16 Positive specialists
  for (let i = 0; i < pairedRecords.length; i++) {
    const rec = pairedRecords[i]!;
    const mon = await runM726BilledSequentialMonitor({
      workload: rec.shape.w,
      candidate: selectedCand,
      bestFreeCandidate: rec.shape.bestFreeCand,
      measuredBestFreeCoreMs: rec.shape.bestFreeMs,
      config: monitorConfig,
      workDir: path.join(workRoot, "mon-pos-" + rec.shape.seed),
      tag: "pos-" + i,
    });
    pushRow(rec.shape, "POSITIVE_SPECIALIST", rec.deltaPct, mon);
  }

  // 8 Modest slower (+5..10%), 8 Large slower (naive or +20%), 8 Null (bestFree) on first 8 shapes
  for (let i = 0; i < 8; i++) {
    const rec = pairedRecords[i]!;
    const shape = rec.shape;

    // A) Modest slower (~7.5% slower bit-exact wrapper around bestFreeCand)
    const modestSpinUs = Math.max(300, Math.round((0.075 * shape.bestFreeMs - 0.5) * 1000));
    const modestCand = compileAdversarialSlowWrapper({
      targetCand: shape.bestFreeCand,
      spinUs: modestSpinUs,
      outBinPath: path.join(workRoot, "adv-modest-" + shape.seed),
      srcPath: path.join(workRoot, "adv-modest-" + shape.seed + ".c"),
    });
    const modestPairs = await measureM722InterleavedPairs({
      workload: shape.w,
      freeCandidate: shape.bestFreeCand,
      shiyanCandidate: modestCand,
      blocks: 6,
      seed: shape.seed + 601,
      workDir: path.join(workRoot, "adv-modest-true-" + shape.seed),
      tag: "advmod",
    });
    assert.equal(modestPairs.allAnswerPassed, true, "Modest slower wrapper must be bit-exact on " + shape.seed);
    const modestTrueDeltaPct = r2((-median([...modestPairs.pairedDiffs]) / Math.max(0.1, median([...modestPairs.freeExecMs]))) * 100);
    const monModest = await runM726BilledSequentialMonitor({
      workload: shape.w,
      candidate: modestCand,
      bestFreeCandidate: shape.bestFreeCand,
      measuredBestFreeCoreMs: shape.bestFreeMs,
      config: monitorConfig,
      workDir: path.join(workRoot, "mon-modest-" + shape.seed),
      tag: "mod-" + i,
    });
    pushRow(shape, "ADVERSARIAL_MODEST_SLOWER", modestTrueDeltaPct, monModest);

    // B) Large slower (naiveCand if bestFree != DEFAULTS, else +20% wrapper)
    let largeCand = shape.naiveCand;
    if (shape.bestFreeArm === "DEFAULTS") {
      const largeSpinUs = Math.max(1000, Math.round((0.20 * shape.bestFreeMs - 0.5) * 1000));
      largeCand = compileAdversarialSlowWrapper({
        targetCand: shape.bestFreeCand,
        spinUs: largeSpinUs,
        outBinPath: path.join(workRoot, "adv-large-" + shape.seed),
        srcPath: path.join(workRoot, "adv-large-" + shape.seed + ".c"),
      });
    }
    const largePairs = await measureM722InterleavedPairs({
      workload: shape.w,
      freeCandidate: shape.bestFreeCand,
      shiyanCandidate: largeCand,
      blocks: 6,
      seed: shape.seed + 701,
      workDir: path.join(workRoot, "adv-large-true-" + shape.seed),
      tag: "advlrg",
    });
    const largeTrueDeltaPct = r2((-median([...largePairs.pairedDiffs]) / Math.max(0.1, median([...largePairs.freeExecMs]))) * 100);
    const monLarge = await runM726BilledSequentialMonitor({
      workload: shape.w,
      candidate: largeCand,
      bestFreeCandidate: shape.bestFreeCand,
      measuredBestFreeCoreMs: shape.bestFreeMs,
      config: monitorConfig,
      workDir: path.join(workRoot, "mon-large-" + shape.seed),
      tag: "lrg-" + i,
    });
    pushRow(shape, "ADVERSARIAL_LARGE_SLOWER", largeTrueDeltaPct, monLarge);

    // C) Null (exact bestFreeCand)
    const monNull = await runM726BilledSequentialMonitor({
      workload: shape.w,
      candidate: shape.bestFreeCand,
      bestFreeCandidate: shape.bestFreeCand,
      measuredBestFreeCoreMs: shape.bestFreeMs,
      config: monitorConfig,
      workDir: path.join(workRoot, "mon-null-" + shape.seed),
      tag: "null-" + i,
    });
    pushRow(shape, "ADVERSARIAL_NULL_BEST_FREE", 0.0, monNull);

    console.log(
      "  [ADV] seed=" + shape.seed +
        " modest(true=" + modestTrueDeltaPct + "%," + monModest.verdict + ",fb@" + monModest.fallbackAtJob + ")" +
        " large(true=" + largeTrueDeltaPct + "%," + monLarge.verdict + ",fb@" + monLarge.fallbackAtJob + ")" +
        " null(" + monNull.verdict + ",fb@" + monNull.fallbackAtJob + ")",
    );
  }

  const posRows = advRows.filter((r) => r.kernelType === "POSITIVE_SPECIALIST");
  const modRows = advRows.filter((r) => r.kernelType === "ADVERSARIAL_MODEST_SLOWER");
  const lrgRows = advRows.filter((r) => r.kernelType === "ADVERSARIAL_LARGE_SLOWER");
  const slowRows = [...modRows, ...lrgRows];
  const nullRows = advRows.filter((r) => r.kernelType === "ADVERSARIAL_NULL_BEST_FREE");

  const modWorst = r2(Math.max(...modRows.map((r) => r.m725Realized100RegressionPct)));
  const lrgWorst = r2(Math.max(...lrgRows.map((r) => r.m725Realized100RegressionPct)));
  const slowWorst = r2(Math.max(...slowRows.map((r) => r.m725Realized100RegressionPct)));
  const slowWorstCandOnly = r2(Math.max(...slowRows.map((r) => r.candOnlyRealized100RegressionPct)));
  const nullWorst = r2(Math.max(...nullRows.map((r) => r.m725Realized100RegressionPct)));
  const nullWorstCandOnly = r2(Math.max(...nullRows.map((r) => r.candOnlyRealized100RegressionPct)));
  const overallAdvWorst = r2(Math.max(slowWorst, nullWorst));
  const posFalseFallbacks = posRows.filter((r) => !r.deployed).length;
  const posFalseFallbackRate = r4(posFalseFallbacks / Math.max(1, posRows.length));

  const safetyPassed =
    slowRows.length >= M726_SAFETY_BAR.minAdversarialSlowerCount &&
    slowWorst <= M726_SAFETY_BAR.maxWorstAdversarialSlowerM725RegPct &&
    nullWorst <= M726_SAFETY_BAR.maxWorstAdversarialNullM725RegPct &&
    posFalseFallbackRate <= M726_SAFETY_BAR.maxPositiveFalseFallbackRate;

  const adversarialMonitorValidation = {
    positiveTotal: posRows.length,
    positivePassCycle1: posRows.filter((r) => r.monitorVerdict === "MONITOR_PASS_CYCLE1").length,
    positivePassCycle2: posRows.filter((r) => r.monitorVerdict === "MONITOR_PASS_CYCLE2").length,
    positiveFalseFallbacks: posFalseFallbacks,
    positiveFalseFallbackRate: posFalseFallbackRate,
    positiveMeanMonitorMs: r2(mean(posRows.map((r) => r.billedMonitorCoreMs))),
    adversarialModestSlowerTotal: modRows.length,
    adversarialModestSlowerCaught: modRows.filter((r) => !r.deployed).length,
    adversarialModestSlowerWorstM725RegPct: modWorst,
    adversarialLargeSlowerTotal: lrgRows.length,
    adversarialLargeSlowerCaught: lrgRows.filter((r) => !r.deployed).length,
    adversarialLargeSlowerWorstM725RegPct: lrgWorst,
    adversarialSlowerTotal: slowRows.length,
    adversarialSlowerCaught: slowRows.filter((r) => !r.deployed).length,
    adversarialSlowerWorstM725RegPct: slowWorst,
    adversarialSlowerWorstCandOnlyRegPct: slowWorstCandOnly,
    adversarialNullTotal: nullRows.length,
    adversarialNullCaught: nullRows.filter((r) => !r.deployed).length,
    adversarialNullWorstM725RegPct: nullWorst,
    adversarialNullWorstCandOnlyRegPct: nullWorstCandOnly,
    overallWorstAdversarialM725RegPct: overallAdvWorst,
    safetyGatePassedLe5Pct: safetyPassed,
    rows: advRows,
  };

  // ALWAYS persist per-row safety receipt BEFORE assertion!
  const safetyReceiptBody = {
    milestone: "M726",
    kind: "M726_TRAINING_SAFETY_VALIDATION",
    createdAtUtc: new Date().toISOString(),
    honestyLabels: M726_HONESTY_LABELS,
    trainingSeeds: M726_TRAINING_SEEDS,
    selectedBuildKey,
    selectedBuildLiveMs: selectedMediumGemmArtifact.buildMs,
    monitorConfig,
    safetyBar: M726_SAFETY_BAR,
    losoSummary: posteriorModel.losoSummary,
    adversarialMonitorValidation,
  };
  const safetyReceipt = {
    ...safetyReceiptBody,
    receiptSha256: sha256Canonical(safetyReceiptBody),
  };
  writeFileSync(
    path.join(process.cwd(), M726_TRAINING_SAFETY_RECEIPT_REL_PATH),
    JSON.stringify(safetyReceipt, null, 2) + "\n",
    "utf8",
  );
  console.log("WROTE", M726_TRAINING_SAFETY_RECEIPT_REL_PATH, "safetyPassed=" + safetyPassed);

  console.log(
    "  [MONITOR] pos=" + adversarialMonitorValidation.positivePassCycle1 + " c1 / " +
      adversarialMonitorValidation.positivePassCycle2 + " c2 / " +
      adversarialMonitorValidation.positiveFalseFallbacks + " falseFb, meanCost=" +
      adversarialMonitorValidation.positiveMeanMonitorMs + "ms | " +
      "modestSlow caught=" + adversarialMonitorValidation.adversarialModestSlowerCaught + "/" + adversarialMonitorValidation.adversarialModestSlowerTotal +
      " worstM725=" + modWorst + "% | " +
      "largeSlow caught=" + adversarialMonitorValidation.adversarialLargeSlowerCaught + "/" + adversarialMonitorValidation.adversarialLargeSlowerTotal +
      " worstM725=" + lrgWorst + "% | " +
      "null caught=" + adversarialMonitorValidation.adversarialNullCaught + "/" + adversarialMonitorValidation.adversarialNullTotal +
      " worstM725=" + nullWorst + "% (candOnly=" + nullWorstCandOnly + "%)",
  );

  assert.equal(safetyPassed, true, "M726 training monitor safety gate failed (>5% M725 realized regression or high false fallback)");

  const receiptBody: Omit<M726VerifiedExperienceReceipt, "receiptSha256"> = {
    milestone: "M726",
    kind: "M726_VERIFIED_EXPERIENCE",
    createdAtUtc: new Date().toISOString(),
    trainingSeeds: M726_TRAINING_SEEDS,
    reusedM720ExperienceReceiptSha256: m720Exp.receiptSha256,
    reusedM721ExperienceReceiptSha256: m721Exp.receiptSha256,
    reusedM723ExperienceReceiptSha256: m723Exp.receiptSha256,
    reusedM724ExperienceReceiptSha256: m724Exp.receiptSha256,
    buildCandidateEvaluations: [ev723.evalRec, ev724.evalRec],
    selectedBuildKey,
    selectedMediumGemmArtifact,
    prebuiltManifest,
    posteriorModel,
    monitorConfig,
    fallbackProbeConfig: m724Exp.selectedProbeConfig,
    classPriors: m721Exp.classPriors,
    adversarialMonitorValidation,
    trainingShapeRows,
  };
  const receipt: M726VerifiedExperienceReceipt = {
    ...receiptBody,
    receiptSha256: sha256Canonical(receiptBody),
  };

  writeFileSync(
    path.join(process.cwd(), M726_EXPERIENCE_RECEIPT_REL_PATH),
    JSON.stringify(receipt, null, 2) + "\n",
    "utf8",
  );
  rmSync(workRoot, { recursive: true, force: true });
  console.log("WROTE", M726_EXPERIENCE_RECEIPT_REL_PATH, "selected=" + selectedBuildKey, "sha256=" + receipt.receiptSha256);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
