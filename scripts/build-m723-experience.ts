/**
 * M723 Medium-GEMM Specialist Kernel Discovery, 8-Fold LOSO, Pre-Compile Skip Prior & Probe LOSO (CPU_LIVE):
 *  - Strictly on training seeds 72300101..72300108 (8 medium_gemm workloads).
 *  - Benchmarks frozen M722 O2_LEAN binary (sy_m720_gemm_mr6_nv23_lean) on the exact same workloads.
 *  - Searches blocking/tiling (MR=4,5,6; NR=16,24), k-unroll (KU=1,2), L1 B-packing (PACKB),
 *    vector width (AVX-512 8-wide vs AVX2 4-wide), and <100ms compile profiles (OG_LEAN, O1_PLUS, O2_TRIM).
 *  - Validates kernel discovery with 8-fold LOSO across training seeds; selects by full-build net benefit
 *    vs best-free without sacrificing kernel performance (keeps M722 binary if it nets more).
 *  - Fits medium_gemm pre-compile zero-build skip prior and reports LOSO false skips.
 *  - Runs 8-fold LOSO on medium_gemm positive, adversarial null, and adversarial slower probes.
 *  - Leaves small_gemm, small_fused, and medium_fused 100% unchanged from frozen M722.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { median } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { deriveWorkloads, searchSeedsFor } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { verifyAnswerOutput } from "../src/lib/optimization-intelligence-plane/m693-selector";
import { runM711BaselineArm, type M711PairedSearchSample } from "../src/lib/optimization-intelligence-plane/m711-engine";
import { ensureM711Binaries, m711WorkloadFlops, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { runM714SymmetricPairedSearchProbe } from "../src/lib/optimization-intelligence-plane/m714-decision-core";
import { evaluateM720ClearNoAdvantageSkipPrior, hodgesLehmannPoint } from "../src/lib/optimization-intelligence-plane/m720-decision-core";
import {
  loadM720VerifiedExperience,
  type M720BestFreeArmStats,
  type M720BestFreeSkipPrior,
} from "../src/lib/optimization-intelligence-plane/m720-experience-store";
import {
  loadAndVerifyM720PrebuiltArtifact,
  M720_GEMM_VARIANTS_SRC_PATH,
  m720CandidateSpec,
} from "../src/lib/optimization-intelligence-plane/m720-levers";
import { loadM721VerifiedExperience, type M721ClassPrior } from "../src/lib/optimization-intelligence-plane/m721-experience-store";
import { verifyM721ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m721-decision-core";
import { measureM722Aa } from "../src/lib/optimization-intelligence-plane/m722-engine";
import { sha256FileBytes } from "../src/lib/optimization-intelligence-plane/m717-levers";
import { evaluateM723EmpiricalBayesProbeGate } from "../src/lib/optimization-intelligence-plane/m723-decision-core";
import type {
  M723CompileProfileId,
  M723ExperienceReceipt,
  M723KernelDiscoveryLosoSummary,
  M723LosoCandidateEval,
  M723MediumGemmVariantEval,
  M723PreCompileSkipLosoSummary,
  M723ProbeDecisionConfig,
  M723Regime,
} from "../src/lib/optimization-intelligence-plane/m723-experience-store";
import {
  buildM723ManifestWithMediumGemm,
  compileM723MediumGemmBinary,
  m723MediumGemmSourceSha,
  verifyM723ReusedM722Calibration,
} from "../src/lib/optimization-intelligence-plane/m723-levers";
import {
  M723_EXPERIENCE_RECEIPT_REL_PATH,
  M723_PRIOR_SEALED_RECEIPT_REL_PATHS,
  M723_TRAINING_SEEDS,
} from "../src/lib/optimization-intelligence-plane/m723-protocol";

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];
const MAX_PROBE_PAIRS = 8;

function runTimed(binPath: string, backend: string, w: MatrixWorkload, outPath: string): { ms: number; ok: boolean } {
  const t0 = performance.now();
  try {
    execFileSync(
      "taskset",
      ["-c", "2", binPath, backend, w.kernelFamily, String(w.m), String(w.n), String(w.k), String(w.batchCount), String(w.inputSeed), "4", outPath],
      { stdio: "pipe" },
    );
    return { ms: performance.now() - t0, ok: true };
  } catch {
    return { ms: performance.now() - t0, ok: false };
  }
}

function fitSkipPrior(
  samples: readonly { bestFreeArm: BaselineArmId; gflops: number; bestFreeMs: number; gainPct: number }[],
): M720BestFreeSkipPrior {
  const n = Math.max(1, samples.length);
  const meanG = samples.reduce((a, s) => a + s.gflops, 0) / n;
  const meanF = samples.reduce((a, s) => a + s.bestFreeMs, 0) / n;
  let numF = 0, denF = 0;
  for (const s of samples) {
    numF += (s.gflops - meanG) * (s.bestFreeMs - meanF);
    denF += (s.gflops - meanG) * (s.gflops - meanG);
  }
  const slope = denF > 1e-9 ? numF / denF : 0;
  const intercept = meanF - slope * meanG;
  const byArm: Partial<Record<BaselineArmId, M720BestFreeArmStats>> = {};
  for (const arm of FREE_ARMS) {
    const sub = samples.filter((s) => s.bestFreeArm === arm);
    if (sub.length === 0) continue;
    const meanGain = sub.reduce((a, s) => a + s.gainPct, 0) / sub.length;
    const sd = Math.sqrt(sub.reduce((a, s) => a + (s.gainPct - meanGain) ** 2, 0) / Math.max(1, sub.length - 1));
    byArm[arm] = {
      count: sub.length,
      meanGainPct: r2(meanGain),
      stdGainPct: r2(Math.max(3.0, sd)),
      minGainPct: r2(Math.min(...sub.map((s) => s.gainPct))),
      maxGainPct: r2(Math.max(...sub.map((s) => s.gainPct))),
    };
  }
  const allGains = samples.map((s) => s.gainPct);
  const meanAll = allGains.reduce((a, x) => a + x, 0) / n;
  const sdAll = Math.sqrt(allGains.reduce((a, x) => a + (x - meanAll) ** 2, 0) / Math.max(1, n - 1));
  return {
    regime: "medium_gemm",
    trainingSamples: samples.length,
    freeInterceptMs: r3(intercept),
    freeSlopeMsPerGflop: r3(slope),
    gainInterceptPct: r2(meanAll),
    gainSlopeOnFreeRatio: 0,
    residualStdPct: r2(Math.max(3.0, sdAll)),
    byBestFreeArm: byArm,
  };
}

function loadPriorSealedMedGemmSpeedups(): { speedups: number[]; sha256s: Record<string, string> } {
  const speedups: number[] = [];
  const sha256s: Record<string, string> = {};
  for (const rel of M723_PRIOR_SEALED_RECEIPT_REL_PATHS) {
    const raw = JSON.parse(readFileSync(path.join(process.cwd(), rel), "utf8")) as {
      receiptSha256?: string;
      results?: readonly { regime?: string; perJobDeltaPct?: number; keptFallback?: boolean }[];
    };
    sha256s[rel] = String(raw.receiptSha256 ?? "");
    for (const r of raw.results ?? []) {
      if (r.regime === "medium_gemm" && !r.keptFallback && typeof r.perJobDeltaPct === "number") {
        speedups.push(r2(-r.perJobDeltaPct));
      }
    }
  }
  return { speedups, sha256s };
}

function buildMedGemmPrior(trainSpeedups: readonly number[], priorSealed: readonly number[]): M721ClassPrior {
  const all = [...trainSpeedups, ...priorSealed];
  const n = Math.max(1, all.length);
  const mean = all.reduce((a, x) => a + x, 0) / n;
  const sd = Math.sqrt(all.reduce((a, x) => a + (x - mean) ** 2, 0) / Math.max(1, n - 1));
  return {
    regime: "medium_gemm",
    specialistClass: "medium_gemm",
    priorMeanPct: r2(mean),
    priorMedianPct: r2(median(all)),
    priorSdPct: r2(Math.max(8.0, sd)),
    rawSdPct: r2(sd),
    trainingSamples: trainSpeedups.length,
    priorSealedSamples: priorSealed.length,
    totalSamples: all.length,
    minSamplePct: r2(Math.min(...all)),
    maxSamplePct: r2(Math.max(...all)),
  };
}

interface ProbeRec {
  readonly searchCostMs: number;
  readonly sample: M711PairedSearchSample;
}

function simulateDecision(
  probes: readonly ProbeRec[],
  noiseFloorPct: number,
  classPrior: M721ClassPrior,
  config: M723ProbeDecisionConfig,
): { deployed: boolean; retried: boolean; extraProbeMs: number } {
  const baseRecs = probes.slice(0, config.baseProbePairs);
  const extract = (recs: readonly ProbeRec[]) => {
    const allBitExact = recs.length > 0 && recs.every((r) => r.sample.answerPassed);
    const valid = recs.filter((r) => !r.sample.excluded && r.sample.answerPassed);
    const baseMed = valid.length > 0 ? median(valid.map((r) => r.sample.baseCoreMs)) : 10;
    const diffs = valid.map((r) => r.sample.baseCoreMs - r.sample.candCoreMs);
    return { allBitExact, diffs, baseCoreMs: baseMed };
  };
  const initGate = evaluateM723EmpiricalBayesProbeGate({
    ...extract(baseRecs),
    noiseFloorPct,
    classPrior,
    config,
    allowRetry: config.retryProbePairs > 0,
  });
  let extraProbeMs = 0;
  for (let i = 5; i < config.baseProbePairs; i++) extraProbeMs += probes[i]?.searchCostMs ?? 0;
  if (initGate.verdict === "INCONCLUSIVE" && config.retryProbePairs > 0) {
    const retryRecs = probes.slice(0, Math.min(probes.length, config.baseProbePairs + config.retryProbePairs));
    for (let i = config.baseProbePairs; i < retryRecs.length; i++) extraProbeMs += retryRecs[i]!.searchCostMs;
    const finalGate = evaluateM723EmpiricalBayesProbeGate({
      ...extract(retryRecs),
      noiseFloorPct,
      classPrior,
      config,
      allowRetry: false,
    });
    return { deployed: finalGate.verdict === "DEPLOY", retried: true, extraProbeMs };
  }
  return { deployed: initGate.verdict === "DEPLOY", retried: false, extraProbeMs };
}

async function main(): Promise<void> {
  const m711Cal = verifyM721ReusedCalibration();
  assert.equal(m711Cal.passed, true);
  const m722Cal = verifyM723ReusedM722Calibration();
  assert.equal(m722Cal.passed, true);
  console.log("[M723-discover] Verified m711-engine & m722-engine sha256 (0/48 A/A calibration reused).");

  const host = readM711HostProfile();
  const baseBins = ensureM711Binaries();
  const m720Exp = loadM720VerifiedExperience();
  const m721Exp = loadM721VerifiedExperience();
  const m722ManifestBuildMs = m720Exp.prebuiltManifest.byClass.medium_gemm.buildMs;

  const tmpDir = "/tmp/m723-discover";
  rmSync(tmpDir, { recursive: true, force: true });
  mkdirSync(tmpDir, { recursive: true });

  const medWorkloads: MatrixWorkload[] = M723_TRAINING_SEEDS.map(
    (s) => deriveWorkloads(s, "train")[1] as MatrixWorkload,
  );
  const armDefs: { arm: BaselineArmId; bin: string; backend: string }[] = [
    { arm: "DEFAULTS", bin: baseBins.naive, backend: "naive" },
    { arm: "EXPERT_SETUP", bin: baseBins.naive, backend: "expert" },
    { arm: "LIBXSMM_OR_OPENBLAS", bin: baseBins.openblas, backend: "openblas" },
  ];

  const bestFreeMed: { arm: BaselineArmId; bin: string; backend: string; ms: number }[] = [];
  for (let i = 0; i < medWorkloads.length; i++) {
    const w = medWorkloads[i]!;
    let best = { ...armDefs[0]!, ms: Infinity };
    for (const a of armDefs) {
      const outPath = path.join(tmpDir, "ref_med_" + i + "_" + a.backend + ".bin");
      const ts: number[] = [];
      for (let r = 0; r < 5; r++) {
        const res = runTimed(a.bin, a.backend, w, outPath);
        if (r >= 1 && res.ok) ts.push(res.ms);
      }
      ts.sort((x, y) => x - y);
      const med = (ts[1]! + ts[2]!) / 2;
      if (med < best.ms) best = { ...a, ms: med };
    }
    bestFreeMed.push(best);
  }
  console.log("[M723-discover] Shapes:", medWorkloads.map((w) => w.m + "x" + w.n + "x" + w.k).join(", "));
  console.log("[M723-discover] Best-free:", bestFreeMed.map((b) => b.ms.toFixed(1) + "ms(" + b.backend + ")").join(", "));

  const candidates: {
    variantId: string;
    variantMacro: string;
    sourceKind: "M722_REF" | "M723_STANDALONE";
    blocking: string;
    packB: boolean;
    vecWidth: "avx512_512" | "avx2_256";
    kUnroll: number;
    srcPath?: string;
    profiles: readonly M723CompileProfileId[];
  }[] = [
    {
      variantId: "sy_m720_gemm_mr6_nv23_lean",
      variantMacro: "M720_VARIANT_SY_M720_GEMM_MR6_NV23_LEAN",
      sourceKind: "M722_REF",
      blocking: "MR6xNR16/24",
      packB: false,
      vecWidth: "avx512_512",
      kUnroll: 1,
      srcPath: M720_GEMM_VARIANTS_SRC_PATH,
      profiles: ["O2_LEAN"],
    },
    {
      variantId: "sy_m723_mr4_ku1",
      variantMacro: "M723_VARIANT_MR4_NV23_KU1",
      sourceKind: "M723_STANDALONE",
      blocking: "MR4xNR16/24",
      packB: false,
      vecWidth: "avx512_512",
      kUnroll: 1,
      profiles: ["OG_LEAN", "O1_PLUS", "O2_TRIM"],
    },
    {
      variantId: "sy_m723_mr4_ku2",
      variantMacro: "M723_VARIANT_MR4_NV23_KU2",
      sourceKind: "M723_STANDALONE",
      blocking: "MR4xNR16/24",
      packB: false,
      vecWidth: "avx512_512",
      kUnroll: 2,
      profiles: ["O1_PLUS", "O2_TRIM"],
    },
    {
      variantId: "sy_m723_mr5_ku1",
      variantMacro: "M723_VARIANT_MR5_NV23_KU1",
      sourceKind: "M723_STANDALONE",
      blocking: "MR5xNR16/24",
      packB: false,
      vecWidth: "avx512_512",
      kUnroll: 1,
      profiles: ["OG_LEAN", "O1_PLUS", "O2_TRIM"],
    },
    {
      variantId: "sy_m723_mr6_ku1",
      variantMacro: "M723_VARIANT_MR6_NV23_KU1",
      sourceKind: "M723_STANDALONE",
      blocking: "MR6xNR16/24",
      packB: false,
      vecWidth: "avx512_512",
      kUnroll: 1,
      profiles: ["O1_PLUS", "O2_TRIM"],
    },
    {
      variantId: "sy_m723_mr6_packb",
      variantMacro: "M723_VARIANT_MR6_NV23_PACKB",
      sourceKind: "M723_STANDALONE",
      blocking: "MR6xNR16/24",
      packB: true,
      vecWidth: "avx512_512",
      kUnroll: 1,
      profiles: ["O1_PLUS", "O2_TRIM"],
    },
    {
      variantId: "sy_m723_avx2_mr4",
      variantMacro: "M723_VARIANT_AVX2_MR4",
      sourceKind: "M723_STANDALONE",
      blocking: "MR4xNR8",
      packB: false,
      vecWidth: "avx2_256",
      kUnroll: 1,
      profiles: ["O1_PLUS", "O2_TRIM"],
    },
  ];

  interface RawEval {
    readonly key: string;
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
    readonly billedBuildForNetMs: number;
    readonly binaryBytes: number;
    readonly bitExactAll: boolean;
    readonly perWorkloadDeltaPct: readonly number[];
    readonly perWorkloadDiffMs: readonly number[];
    readonly meanDeltaPct: number;
    readonly meanPairedDiffMs: number;
    readonly fullBuildAwareScore100Ms: number;
  }

  const rawEvals: RawEval[] = [];
  for (const c of candidates) {
    for (const prof of c.profiles) {
      const outBin = path.join(tmpDir, "eval_" + c.variantId + "_" + prof);
      const bms: number[] = [];
      let compileFlags: readonly string[] = [];
      for (let r = 0; r < 3; r++) {
        const comp = compileM723MediumGemmBinary({
          variantMacro: c.variantMacro,
          compileProfile: prof,
          outBinPath: outBin,
          srcPath: c.srcPath,
          host,
        });
        bms.push(comp.compileAndLinkMs);
        compileFlags = comp.compileFlags;
      }
      bms.sort((a, b) => a - b);
      const buildMs = r3(bms[1]!);
      const billedBuildForNetMs = c.sourceKind === "M722_REF" ? m722ManifestBuildMs : buildMs;
      const { bytes } = sha256FileBytes(outBin);

      const perWorkloadDeltaPct: number[] = [];
      const perWorkloadDiffMs: number[] = [];
      let bitExactAll = true;
      for (let i = 0; i < medWorkloads.length; i++) {
        const w = medWorkloads[i]!;
        const bf = bestFreeMed[i]!;
        const outCand = path.join(tmpDir, "cand_" + c.variantId + "_" + prof + "_" + i + ".bin");
        const outFree = path.join(tmpDir, "free_" + c.variantId + "_" + prof + "_" + i + ".bin");
        const diffs: number[] = [];
        const frees: number[] = [];
        for (let p = 0; p < 7; p++) {
          const ab = p % 2 === 0;
          const rA = ab ? runTimed(bf.bin, bf.backend, w, outFree) : runTimed(outBin, c.variantId, w, outCand);
          const rB = ab ? runTimed(outBin, c.variantId, w, outCand) : runTimed(bf.bin, bf.backend, w, outFree);
          const fMs = ab ? rA.ms : rB.ms;
          const cMs = ab ? rB.ms : rA.ms;
          if (p === 0) {
            if (!verifyAnswerOutput(w, outCand)) bitExactAll = false;
          } else {
            diffs.push(fMs - cMs);
            frees.push(fMs);
          }
        }
        diffs.sort((a, b) => a - b);
        frees.sort((a, b) => a - b);
        const medDiff = r3((diffs[2]! + diffs[3]!) / 2);
        const medFree = (frees[2]! + frees[3]!) / 2;
        perWorkloadDiffMs.push(medDiff);
        perWorkloadDeltaPct.push(r2((-medDiff / Math.max(0.1, medFree)) * 100));
      }
      const meanDiff = r3(perWorkloadDiffMs.reduce((a, x) => a + x, 0) / medWorkloads.length);
      const meanDelta = r2(perWorkloadDeltaPct.reduce((a, x) => a + x, 0) / medWorkloads.length);
      const score100 = r1(meanDiff * 100 - billedBuildForNetMs);

      rawEvals.push({
        key: c.variantId + ":" + prof,
        variantId: c.variantId,
        variantMacro: c.variantMacro,
        sourceKind: c.sourceKind,
        blocking: c.blocking,
        packB: c.packB,
        vecWidth: c.vecWidth,
        kUnroll: c.kUnroll,
        compileProfile: prof,
        compileFlags,
        buildMs,
        billedBuildForNetMs,
        binaryBytes: bytes,
        bitExactAll,
        perWorkloadDeltaPct,
        perWorkloadDiffMs,
        meanDeltaPct: meanDelta,
        meanPairedDiffMs: meanDiff,
        fullBuildAwareScore100Ms: score100,
      });
      console.log(
        "[M723-discover] " +
          (c.variantId + ":" + prof).padEnd(30) +
          " build=" + buildMs.toFixed(1) + "ms" +
          " delta=" + meanDelta.toFixed(2) + "%" +
          " sav=" + meanDiff.toFixed(2) + "ms" +
          " net100=" + score100.toFixed(1) + "ms" +
          " exact=" + bitExactAll,
      );
    }
  }

  const m722Ref = rawEvals.find((e) => e.sourceKind === "M722_REF")!;

  // 8-Fold LOSO Kernel Discovery Validation across training seeds 72300101..72300108
  const selectOnIndices = (idxs: readonly number[]): RawEval => {
    const scoreOf = (e: RawEval) => {
      const nets = idxs.map((i) => e.perWorkloadDiffMs[i]! * 100 - e.billedBuildForNetMs);
      const meanNet = nets.reduce((a, b) => a + b, 0) / nets.length;
      const sdNet =
        nets.length > 1
          ? Math.sqrt(nets.reduce((a, v) => a + (v - meanNet) * (v - meanNet), 0) / (nets.length - 1))
          : 0;
      const mDelta = idxs.reduce((a, i) => a + e.perWorkloadDeltaPct[i]!, 0) / idxs.length;
      return { net100: meanNet, riskAdjNet100: meanNet - 0.5 * sdNet, mDelta };
    };
    const refS = scoreOf(m722Ref);
    const pool = rawEvals.filter((e) => {
      if (!e.bitExactAll) return false;
      if (e.sourceKind === "M722_REF") return true;
      const s = scoreOf(e);
      // Require <100ms build AND no sacrificing kernel performance (within 0.5pp of M722 ref)
      return e.buildMs < 100.0 && s.mDelta <= refS.mDelta + 0.5;
    });
    pool.sort((a, b) => scoreOf(b).riskAdjNet100 - scoreOf(a).riskAdjNet100);
    return pool[0]!;
  };

  const foldWinners: Array<M723KernelDiscoveryLosoSummary["foldWinners"][number]> = [];
  for (let hold = 0; hold < medWorkloads.length; hold++) {
    const trainIdxs = medWorkloads.map((_, i) => i).filter((i) => i !== hold);
    const w = selectOnIndices(trainIdxs);
    const hoDelta = w.perWorkloadDeltaPct[hold]!;
    const hoNet = r1(w.perWorkloadDiffMs[hold]! * 100 - w.billedBuildForNetMs);
    const refHoDelta = m722Ref.perWorkloadDeltaPct[hold]!;
    const refHoNet = r1(m722Ref.perWorkloadDiffMs[hold]! * 100 - m722Ref.billedBuildForNetMs);
    foldWinners.push({
      heldOutSeed: M723_TRAINING_SEEDS[hold]!,
      selectedCandidateKey: w.key,
      heldOutDeltaPct: hoDelta,
      heldOutNet100Ms: hoNet,
      m722RefHeldOutDeltaPct: refHoDelta,
      m722RefHeldOutNet100Ms: refHoNet,
    });
  }
  const meanLosoDeltaPct = r2(foldWinners.reduce((a, f) => a + f.heldOutDeltaPct, 0) / foldWinners.length);
  const meanLosoNet100Ms = r1(foldWinners.reduce((a, f) => a + f.heldOutNet100Ms, 0) / foldWinners.length);
  const m722RefMeanDeltaPct = r2(foldWinners.reduce((a, f) => a + f.m722RefHeldOutDeltaPct, 0) / foldWinners.length);
  const m722RefMeanNet100Ms = r1(foldWinners.reduce((a, f) => a + f.m722RefHeldOutNet100Ms, 0) / foldWinners.length);

  const kernelDiscoveryLoso: M723KernelDiscoveryLosoSummary = {
    folds: foldWinners.length,
    foldWinners,
    meanLosoDeltaPct,
    meanLosoNet100Ms,
    m722RefMeanDeltaPct,
    m722RefMeanNet100Ms,
    losoNetGainVsM722Ms: r1(meanLosoNet100Ms - m722RefMeanNet100Ms),
  };

  // Final selection on all 8 training seeds
  const chosen = selectOnIndices(medWorkloads.map((_, i) => i));
  console.log(
    "[M723-discover] FINAL SELECTED:", chosen.key,
    "build=" + chosen.buildMs + "ms (M722=" + m722ManifestBuildMs + "ms)",
    "delta=" + chosen.meanDeltaPct + "% (M722=" + m722Ref.meanDeltaPct + "%)",
    "net100=" + chosen.fullBuildAwareScore100Ms + "ms (M722=" + m722Ref.fullBuildAwareScore100Ms + "ms)",
    "LOSO net100=" + meanLosoNet100Ms + "ms vs M722 " + m722RefMeanNet100Ms + "ms",
  );

  const variantEvaluations: M723MediumGemmVariantEval[] = rawEvals.map((e) => ({
    variantId: e.variantId,
    variantMacro: e.variantMacro,
    sourceKind: e.sourceKind,
    blocking: e.blocking,
    packB: e.packB,
    vecWidth: e.vecWidth,
    kUnroll: e.kUnroll,
    compileProfile: e.compileProfile,
    compileFlags: e.compileFlags,
    buildMs: e.buildMs,
    binaryBytes: e.binaryBytes,
    trainingSamples: medWorkloads.length,
    bitExactAll: e.bitExactAll,
    perWorkloadDeltaPct: e.perWorkloadDeltaPct,
    perWorkloadDiffMs: e.perWorkloadDiffMs,
    meanDeltaPctVsBestFree: e.meanDeltaPct,
    meanPairedDiffMs: e.meanPairedDiffMs,
    fullBuildAwareScore100Ms: e.fullBuildAwareScore100Ms,
    buildReductionVsM722Ms: r3(m722ManifestBuildMs - e.buildMs),
    runtimeImpactVsM722Pp: r2(e.meanDeltaPct - m722Ref.meanDeltaPct),
    admitted: e.key === chosen.key,
    reason:
      e.key === chosen.key
        ? "Admitted: highest full-build N=100 net benefit (" + e.fullBuildAwareScore100Ms + "ms) with <100ms build and no performance sacrifice vs M722"
        : e.sourceKind === "M722_REF"
          ? "Frozen M722 reference baseline (O2_LEAN, 129.9ms manifest)"
          : "Not selected (net100=" + e.fullBuildAwareScore100Ms + "ms, build=" + e.buildMs + "ms, delta=" + e.meanDeltaPct + "%)",
  }));

  // Build final prebuilt binary ONCE (or reuse M722's if M722_REF won)
  const { mediumGemmEntry, manifest } =
    chosen.sourceKind === "M722_REF"
      ? { mediumGemmEntry: m720Exp.prebuiltManifest.byClass.medium_gemm, manifest: m720Exp.prebuiltManifest }
      : buildM723ManifestWithMediumGemm({
          baseM720Manifest: m720Exp.prebuiltManifest,
          variantId: chosen.variantId,
          variantMacro: chosen.variantMacro,
          compileProfile: chosen.compileProfile,
          host,
        });
  console.log("[M723-discover] Prebuilt medium_gemm:", mediumGemmEntry.binaryRelPath, "live buildMs=" + mediumGemmEntry.buildMs + "ms");

  // Part 2: Pre-compile zero-build skip prior (8-fold LOSO reporting false skips)
  const skipSamples = medWorkloads.map((w, i) => ({
    workload: w,
    bestFreeArm: bestFreeMed[i]!.arm,
    gflops: m711WorkloadFlops(w) / 1e9,
    bestFreeMs: bestFreeMed[i]!.ms,
    gainPct: r2(-chosen.perWorkloadDeltaPct[i]!),
  }));
  const tRoute0 = performance.now();
  const fullMedSkipPrior = fitSkipPrior(skipSamples);
  const preProbePriors: Record<M723Regime, M720BestFreeSkipPrior> = {
    ...m720Exp.priors,
    medium_gemm: fullMedSkipPrior,
  };
  const preProbeRoutingCoreMs = r3(Math.max(0.01, performance.now() - tRoute0));

  let skipCount = 0, trueSkips = 0, falseSkips = 0;
  for (let hold = 0; hold < skipSamples.length; hold++) {
    const foldPrior = fitSkipPrior(skipSamples.filter((_, i) => i !== hold));
    const s = skipSamples[hold]!;
    const dec = evaluateM720ClearNoAdvantageSkipPrior({
      workload: s.workload,
      bestFreeArm: s.bestFreeArm,
      measuredBestFreeCoreMs: s.bestFreeMs,
      priors: { ...m720Exp.priors, medium_gemm: foldPrior },
      preProbeRoutingCoreMs,
    });
    if (dec.shouldSkipPreProbe) {
      skipCount++;
      if (s.gainPct <= 0) trueSkips++;
      else falseSkips++;
    }
  }
  const preCompileSkipLoso: M723PreCompileSkipLosoSummary = {
    totalWorkloads: skipSamples.length,
    skippedCount: skipCount,
    trueSkips,
    falseSkips,
    falseSkipRatePct: r2((falseSkips / Math.max(1, skipSamples.length)) * 100),
    routingOverheadCoreMs: preProbeRoutingCoreMs,
  };
  console.log("[M723-skip-loso]", JSON.stringify(preCompileSkipLoso));

  // Part 3: Medium-GEMM Probe/Prior 8-fold LOSO (8 medium_gemm workloads only)
  const priorSealed = loadPriorSealedMedGemmSpeedups();
  const mgTrainData: {
    seed: number;
    workload: MatrixWorkload;
    aaNoiseFloorPct: number;
    posProbes: ProbeRec[];
    posTrueSpeedupPct: number;
    advNullProbes: ProbeRec[];
    advSlowerProbes: ProbeRec[];
    advSlowerTrueDeltaPct: number;
  }[] = [];

  for (let i = 0; i < medWorkloads.length; i++) {
    const seed = M723_TRAINING_SEEDS[i]!;
    const w = medWorkloads[i]!;
    const wDir = path.join(tmpDir, "loso_" + w.workloadId);
    mkdirSync(wDir, { recursive: true });

    let bestFreeMs = Number.POSITIVE_INFINITY;
    let bestFreeCand: CandidateSpec | null = null;
    let naiveCand: CandidateSpec | null = null;
    let naiveMs = 0;
    for (const arm of FREE_ARMS) {
      const b = await runM711BaselineArm({
        workload: w,
        arm,
        budget: 1,
        workDir: path.join(wDir, "free_" + arm),
        seed: seed + 17,
      });
      if (arm === "DEFAULTS") {
        naiveCand = b.chosen.candidate;
        naiveMs = b.chosen.costMs;
      }
      if (b.chosen.costMs < bestFreeMs) {
        bestFreeMs = b.chosen.costMs;
        bestFreeCand = b.chosen.candidate;
      }
    }
    assert.ok(bestFreeCand && naiveCand);
    const aa = await measureM722Aa(w, path.join(wDir, "aa"), seed + 33, { blocks: 8 });
    const artifact = loadAndVerifyM720PrebuiltArtifact({ specialistClass: "medium_gemm", manifest, host });
    const cand = m720CandidateSpec(artifact.variantId, artifact.binaryPath);
    const sSeeds = searchSeedsFor(seed, 8);

    const collectProbes = async (c: CandidateSpec, tag: string): Promise<ProbeRec[]> => {
      const recs: ProbeRec[] = [];
      for (let j = 0; j < MAX_PROBE_PAIRS; j++) {
        const p = await runM714SymmetricPairedSearchProbe({
          workload: w,
          candidate: c,
          bestFreeCandidate: bestFreeCand!,
          workDir: path.join(wDir, tag + "_" + j),
          pairSeed: (sSeeds[j] ?? seed + 500 + j) + (tag === "pos" ? 0 : tag === "null" ? 1000 : 2000),
        });
        recs.push({ searchCostMs: p.searchCostMs, sample: p.pairedSearchSample });
      }
      return recs;
    };

    const posProbes = await collectProbes(cand, "pos");
    const advNullProbes = await collectProbes(bestFreeCand, "null");
    const advSlowerProbes = await collectProbes(naiveCand, "slower");
    const validPos = posProbes.filter((r) => !r.sample.excluded && r.sample.answerPassed);
    const posPcts = validPos.map((r) => ((r.sample.baseCoreMs - r.sample.candCoreMs) / Math.max(1e-6, r.sample.baseCoreMs)) * 100);
    const posTrueSpeedupPct = posPcts.length > 0 ? r2(hodgesLehmannPoint(posPcts)) : 0;
    const validSlow = advSlowerProbes.filter((r) => !r.sample.excluded && r.sample.answerPassed);
    const slowDeltas = validSlow.map((r) => ((r.sample.candCoreMs - r.sample.baseCoreMs) / Math.max(1e-6, r.sample.baseCoreMs)) * 100);
    const advSlowerTrueDeltaPct = slowDeltas.length > 0 ? r2(hodgesLehmannPoint(slowDeltas)) : r2(((naiveMs - bestFreeMs) / Math.max(1e-6, bestFreeMs)) * 100);

    mgTrainData.push({
      seed,
      workload: w,
      aaNoiseFloorPct: aa.noiseFloorPct,
      posProbes,
      posTrueSpeedupPct,
      advNullProbes,
      advSlowerProbes,
      advSlowerTrueDeltaPct,
    });
    console.log("[M723-probe-loso] " + w.workloadId + " aa=" + aa.noiseFloorPct.toFixed(1) + "% pos=" + posTrueSpeedupPct.toFixed(1) + "% slower=+" + advSlowerTrueDeltaPct.toFixed(1) + "%");
  }

  const baseM722Cfg = m721Exp.selectedConfig;
  const cleanTrainSpeedups = chosen.perWorkloadDeltaPct.map((d) => r2(-d));
  const losoSpecs: { label: string; config: M723ProbeDecisionConfig }[] = [
    { label: "M722_baseline_cfg", config: { ...baseM722Cfg, initialNegativeVetoPct: baseM722Cfg.negativeVetoPct, allowRetryOnInitialNegative: false } },
    { label: "M723_retry_z1.0_thr2.0_w45", config: { ...baseM722Cfg, initialNegativeVetoPct: -8.0, allowRetryOnInitialNegative: true } },
    { label: "M723_retry_z0.75_thr1.0_w55", config: { ...baseM722Cfg, posteriorZ: 0.75, minPosteriorThresholdPct: 1.0, maxPriorWeight: 0.55, noiseFloorScale: 0.35, initialNegativeVetoPct: -10.0, allowRetryOnInitialNegative: true } },
    { label: "M723_retry_z0.50_thr0.5_w60", config: { ...baseM722Cfg, posteriorZ: 0.50, minPosteriorThresholdPct: 0.5, maxPriorWeight: 0.60, noiseFloorScale: 0.25, initialNegativeVetoPct: -12.0, allowRetryOnInitialNegative: true } },
    { label: "M723_retry_z0.50_thr0.0_w60", config: { ...baseM722Cfg, posteriorZ: 0.50, minPosteriorThresholdPct: 0.0, maxPriorWeight: 0.60, noiseFloorScale: 0.25, initialNegativeVetoPct: -12.0, allowRetryOnInitialNegative: true } },
  ];

  const evalSpec = (spec: { label: string; config: M723ProbeDecisionConfig }) => {
    let mgPos = 0, mgFF = 0, retries = 0, extraSum = 0;
    let nullTotal = 0, nullFD = 0, slowTotal = 0, slowFD = 0, worstReg = 0;
    for (let hold = 0; hold < mgTrainData.length; hold++) {
      const trainSpeedups = cleanTrainSpeedups.filter((_, i) => i !== hold);
      const prior = buildMedGemmPrior(trainSpeedups, priorSealed.speedups);
      const d = mgTrainData[hold]!;
      // Use clean warm discovery speedup to define true positive medium_gemm workloads
      if (cleanTrainSpeedups[hold]! >= 5.0) {
        mgPos++;
        const r = simulateDecision(d.posProbes, d.aaNoiseFloorPct, prior, spec.config);
        if (!r.deployed) mgFF++;
        if (r.retried) retries++;
        extraSum += r.extraProbeMs;
      }
      nullTotal++;
      if (simulateDecision(d.advNullProbes, d.aaNoiseFloorPct, prior, spec.config).deployed) nullFD++;
      if (d.advSlowerTrueDeltaPct > 5.0) {
        slowTotal++;
        if (simulateDecision(d.advSlowerProbes, d.aaNoiseFloorPct, prior, spec.config).deployed) {
          slowFD++;
          worstReg = Math.max(worstReg, d.advSlowerTrueDeltaPct);
        }
      }
    }
    return { mgPos, mgFF, retries, avgExtraProbeMs: r2(extraSum / Math.max(1, mgPos)), nullTotal, nullFD, slowTotal, slowFD, worstReg: r2(worstReg) };
  };

  const rawLoso = losoSpecs.map((s) => ({ spec: s, res: evalSpec(s) }));
  const m722Base = rawLoso[0]!.res;
  const elig = rawLoso.filter((x) => x.res.worstReg <= 5.0 && x.res.slowFD === 0);
  elig.sort((a, b) => {
    if (a.res.mgFF !== b.res.mgFF) return a.res.mgFF - b.res.mgFF;
    if (a.res.avgExtraProbeMs !== b.res.avgExtraProbeMs) return a.res.avgExtraProbeMs - b.res.avgExtraProbeMs;
    return b.spec.config.posteriorZ - a.spec.config.posteriorZ;
  });
  const selLoso = elig[0]!;

  const losoCandidates: M723LosoCandidateEval[] = rawLoso.map(({ spec, res }) => ({
    candidateLabel: spec.label,
    config: spec.config,
    mediumGemmPositiveWorkloads: res.mgPos,
    mediumGemmFalseFallbacks: res.mgFF,
    positiveRetriesTriggered: res.retries,
    avgExtraProbeMs: res.avgExtraProbeMs,
    adversarialNullWorkloads: res.nullTotal,
    adversarialNullFalseDeploys: res.nullFD,
    adversarialSlowerWorkloads: res.slowTotal,
    adversarialSlowerFalseDeploys: res.slowFD,
    adversarialWorstRegressionPct: res.worstReg,
    m722MediumGemmFalseFallbacks: m722Base.mgFF,
    eligible: res.worstReg <= 5.0 && res.slowFD === 0,
    selected: spec.label === selLoso.spec.label,
    reason:
      spec.label === selLoso.spec.label
        ? "Selected: 0% slower false-deploy, worstReg=" + res.worstReg + "%, retry-enabled for noisy initial 5-pair probes"
        : "Not selected",
  }));

  const classPriors: Record<M723Regime, M721ClassPrior> = {
    ...m721Exp.classPriors,
    medium_gemm: buildMedGemmPrior(cleanTrainSpeedups, priorSealed.speedups),
  };

  const receiptBody = {
    milestone: "M723" as const,
    kind: "M723_EXPERIENCE_RECEIPT" as const,
    createdAtUtc: new Date().toISOString(),
    trainingSeeds: M723_TRAINING_SEEDS,
    priorSealedReceiptRelPaths: M723_PRIOR_SEALED_RECEIPT_REL_PATHS,
    priorSealedReceiptSha256s: priorSealed.sha256s,
    reusedM720ExperienceReceiptSha256: m720Exp.receiptSha256,
    reusedM721ExperienceReceiptSha256: m721Exp.receiptSha256,
    mediumGemmSourceSha256: m723MediumGemmSourceSha(),
    m722MediumGemmReference: {
      variantId: m720Exp.prebuiltManifest.byClass.medium_gemm.variantId,
      compileProfile: m720Exp.prebuiltManifest.byClass.medium_gemm.compileProfile,
      manifestBuildMs: m722ManifestBuildMs,
      liveCompileBuildMs: m722Ref.buildMs,
      trainingMeanDeltaPct: m722Ref.meanDeltaPct,
      trainingNet100Ms: m722Ref.fullBuildAwareScore100Ms,
    },
    mediumGemmVariantEvaluations: variantEvaluations,
    kernelDiscoveryLoso,
    selectedMediumGemmArtifact: mediumGemmEntry,
    prebuiltManifest: manifest,
    preProbePriors,
    preCompileSkipLoso,
    preProbeRoutingCoreMs,
    classPriors,
    selectedConfig: selLoso.spec.config,
    losoCandidates,
  };

  const receipt: M723ExperienceReceipt = {
    ...receiptBody,
    receiptSha256: sha256Canonical(receiptBody),
  };
  writeFileSync(path.join(process.cwd(), M723_EXPERIENCE_RECEIPT_REL_PATH), JSON.stringify(receipt, null, 2) + "\n");
  console.log("[M723-discover] SIGNED receipt sha=" + receipt.receiptSha256.slice(0, 12));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
