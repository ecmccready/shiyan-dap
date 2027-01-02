/**
 * Build M720 Ultra-Lean Prebuilt Specialist Artifacts & Verified Experience Receipt (CPU_LIVE):
 *  1) Evaluates candidate (variant, compileProfile) pairs strictly on M720_TRAINING_SEEDS (72000101..72000108)
 *     for small_gemm, medium_gemm, and fused.
 *  2) Admits per class by the M718 rule: among bit-exact candidates within 1.0pp of the fastest training
 *     delta vs best-free, pick the one with the LOWEST buildMs.
 *  3) Verifies bit-exact fused parity between shiyan_m720_fused.c and M711/M718 fused reference.
 *  4) Builds the 3 admitted prebuilt ELF binaries ONCE into hw/m686-intelligence-plane/.cache/m720-prebuilt/
 *     and records SHA-256, bytes, live buildMs, and build-cost reduction vs frozen M718.
 *  5) Fits best-free-aware skip priors strictly on 720001xx training seeds and validates the GEMM fallback
 *     decision via 8-fold LOSO CV on training seeds comparing M718's non-robust mean/SD gate vs M720's
 *     robust Hodges-Lehmann + MAD-SE gate.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { BaselineArmId, MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { deriveWorkloads } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { verifyAnswerOutput } from "../src/lib/optimization-intelligence-plane/m693-selector";
import { ensureM711Binaries, m711WorkloadFlops, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { m712RegimeFor } from "../src/lib/optimization-intelligence-plane/m712-archive";
import type { M720BestFreeArmStats, M720BestFreeSkipPrior } from "../src/lib/optimization-intelligence-plane/m720-experience-store";
import { readM717HostCpuProfile, sha256FileBytes } from "../src/lib/optimization-intelligence-plane/m717-levers";
import { loadM718VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m718-experience-store";
import { M718_GEMM_PROBE_GATE } from "../src/lib/optimization-intelligence-plane/m718-protocol";
import { evaluateM720GemmProbeGate } from "../src/lib/optimization-intelligence-plane/m720-decision-core";
import type {
  M720CompileProfileId,
  M720ExperienceReceipt,
  M720GemmFallbackLosoSummary,
  M720Regime,
  M720SpecialistClass,
  M720VariantBuildEvaluation,
} from "../src/lib/optimization-intelligence-plane/m720-experience-store";
import {
  buildM720PrebuiltArtifacts,
  compileM720SingleSpecialistBinary,
  m720FusedSourceSha,
  m720GemmVariantsSourceSha,
} from "../src/lib/optimization-intelligence-plane/m720-levers";
import {
  M720_EXPERIENCE_RECEIPT_REL_PATH,
  M720_PRE_PROBE_SKIP,
  M720_TRAINING_SEEDS,
} from "../src/lib/optimization-intelligence-plane/m720-protocol";

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r2 = (v: number) => Math.round(v * 100) / 100;
const r1 = (v: number) => Math.round(v * 10) / 10;

const ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];
const COMPILE_PROFILES: readonly M720CompileProfileId[] = ["OG_LEAN", "O1_FAST", "O1_LEAN", "O2_TRIM", "O2_LEAN"];

interface TrainSample {
  readonly seed: number;
  readonly workloadId: string;
  readonly regime: M720Regime;
  readonly bestFreeArm: BaselineArmId;
  readonly gflops: number;
  readonly bestFreeMs: number;
  readonly candMs: number;
  readonly gainPct: number;
  readonly diffMs: number;
}

function runTimed(binPath: string, backend: string, w: MatrixWorkload, outPath: string, variantId?: string): { ms: number; ok: boolean } {
  const bk = variantId ?? backend;
  const t0 = performance.now();
  try {
    execFileSync(
      "taskset",
      ["-c", "2", binPath, bk, w.kernelFamily, String(w.m), String(w.n), String(w.k), String(w.batchCount), String(w.inputSeed), "4", outPath],
      { stdio: "pipe" },
    );
    return { ms: performance.now() - t0, ok: true };
  } catch {
    return { ms: performance.now() - t0, ok: false };
  }
}

function fitPrior(regime: M720Regime, samples: readonly TrainSample[]): M720BestFreeSkipPrior {
  const n = samples.length;
  const meanG = samples.reduce((a, s) => a + s.gflops, 0) / Math.max(1, n);
  const meanF = samples.reduce((a, s) => a + s.bestFreeMs, 0) / Math.max(1, n);
  let numF = 0, denF = 0;
  for (const s of samples) {
    numF += (s.gflops - meanG) * (s.bestFreeMs - meanF);
    denF += (s.gflops - meanG) * (s.gflops - meanG);
  }
  const freeSlope = denF > 1e-9 ? numF / denF : 0;
  const freeIntercept = meanF - freeSlope * meanG;

  const ratios = samples.map((s) => s.bestFreeMs / Math.max(1.0, freeIntercept + freeSlope * s.gflops));
  const meanR = ratios.reduce((a, x) => a + x, 0) / Math.max(1, n);
  const meanGain = samples.reduce((a, s) => a + s.gainPct, 0) / Math.max(1, n);
  let numG = 0, denG = 0;
  for (let i = 0; i < n; i++) {
    numG += (ratios[i]! - meanR) * (samples[i]!.gainPct - meanGain);
    denG += (ratios[i]! - meanR) * (ratios[i]! - meanR);
  }
  const gainSlope = denG > 1e-9 ? numG / denG : 0;
  const gainIntercept = meanGain - gainSlope * meanR;
  const resSq = samples.reduce((a, s, i) => {
    const pred = gainIntercept + gainSlope * ratios[i]!;
    return a + (s.gainPct - pred) * (s.gainPct - pred);
  }, 0);
  const residualStdPct = Math.max(2.0, Math.sqrt(resSq / Math.max(1, n - 2)));

  const byBestFreeArm: Partial<Record<BaselineArmId, M720BestFreeArmStats>> = {};
  for (const arm of ARMS) {
    const as = samples.filter((s) => s.bestFreeArm === arm);
    if (as.length === 0) continue;
    const m = as.reduce((a, s) => a + s.gainPct, 0) / as.length;
    const v = as.length > 1 ? as.reduce((a, s) => a + (s.gainPct - m) * (s.gainPct - m), 0) / (as.length - 1) : residualStdPct * residualStdPct;
    byBestFreeArm[arm] = {
      count: as.length,
      meanGainPct: r2(m),
      stdGainPct: r2(Math.max(1.5, Math.sqrt(v))),
      minGainPct: r2(Math.min(...as.map((s) => s.gainPct))),
      maxGainPct: r2(Math.max(...as.map((s) => s.gainPct))),
    };
  }

  return {
    regime,
    trainingSamples: n,
    freeInterceptMs: r3(freeIntercept),
    freeSlopeMsPerGflop: r3(freeSlope),
    gainInterceptPct: r2(gainIntercept),
    gainSlopeOnFreeRatio: r2(gainSlope),
    residualStdPct: r2(residualStdPct),
    byBestFreeArm,
  };
}

function evalPreProbeSkip(prior: M720BestFreeSkipPrior, s: TrainSample): boolean {
  const expectedFree = Math.max(1.0, prior.freeInterceptMs + prior.freeSlopeMsPerGflop * s.gflops);
  const ratio = s.bestFreeMs / expectedFree;
  const rawPred = prior.gainInterceptPct + prior.gainSlopeOnFreeRatio * ratio;
  const armStats = prior.byBestFreeArm[s.bestFreeArm];
  const armCount = armStats?.count ?? 0;
  let pred = rawPred;
  let unc = prior.residualStdPct;
  if (armStats && armStats.count >= 2) {
    const wArm = Math.min(0.75, armStats.count / (armStats.count + 2));
    pred = wArm * armStats.meanGainPct + (1 - wArm) * rawPred;
    unc = Math.max(armStats.stdGainPct, 0.5 * prior.residualStdPct);
  }
  const ucb = pred + M720_PRE_PROBE_SKIP.ucbZ * unc;
  return armCount >= M720_PRE_PROBE_SKIP.minArmSamplesForSkip && ucb < 0;
}

async function main(): Promise<void> {
  const host = readM711HostProfile();
  const hostCpuProfile = readM717HostCpuProfile(host);
  const baseBins = ensureM711Binaries();
  const m718Exp = loadM718VerifiedExperience();
  const m718RefTotalBuildMs = m718Exp.prebuiltManifest.totalBuildMs;
  const m711ShiyanBin = baseBins.shiyan;

  const tmpDir = "/tmp/m720-build-exp";
  rmSync(tmpDir, { recursive: true, force: true });
  mkdirSync(tmpDir, { recursive: true });

  const trainWorkloads: { seed: number; w: MatrixWorkload; regime: M720Regime }[] = [];
  for (const seed of M720_TRAINING_SEEDS) {
    const ws = deriveWorkloads(seed, "train").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
    for (const w of ws) {
      trainWorkloads.push({ seed, w, regime: m712RegimeFor(w) });
    }
  }

  const freeInfo = new Map<string, { bestFreeArm: BaselineArmId; bestFreeBin: string; bestFreeBackend: string; bestFreeMs: number; refOut: string }>();
  const armBins: Partial<Record<BaselineArmId, { bin: string; backend: string }>> = {
    DEFAULTS: { bin: baseBins.naive, backend: "naive" },
    EXPERT_SETUP: { bin: baseBins.naive, backend: "expert" },
    LIBXSMM_OR_OPENBLAS: { bin: baseBins.openblas, backend: "openblas" },
  };
  for (const item of trainWorkloads) {
    let bestArm: BaselineArmId = "DEFAULTS";
    let bestBin = baseBins.naive;
    let bestBackend = "naive";
    let bestMs = Number.POSITIVE_INFINITY;
    let bestOut = "";
    for (const arm of ARMS) {
      const outPath = path.join(tmpDir, item.w.workloadId + "_" + arm + ".bin");
      const ts: number[] = [];
      for (let rep = 0; rep < 3; rep++) {
        ts.push(runTimed(armBins[arm]!.bin, armBins[arm]!.backend, item.w, outPath).ms);
      }
      ts.sort((a, b) => a - b);
      const med = ts[1]!;
      if (med < bestMs) {
        bestMs = med;
        bestArm = arm;
        bestBin = armBins[arm]!.bin;
        bestBackend = armBins[arm]!.backend;
        bestOut = outPath;
      }
    }
    freeInfo.set(item.w.workloadId, { bestFreeArm: bestArm, bestFreeBin: bestBin, bestFreeBackend: bestBackend, bestFreeMs: bestMs, refOut: bestOut });
  }

  const candidatesByClass: Record<M720SpecialistClass, readonly { variantId: string; variantMacro?: string }[]> = {
    small_gemm: [
      { variantId: "sy_m720_gemm_fullm_lean", variantMacro: "M720_VARIANT_SY_M720_GEMM_FULLM_LEAN" },
      { variantId: "sy_m715_gemm_fullm_zmm", variantMacro: "M720_VARIANT_SY_M715_GEMM_FULLM_ZMM" },
    ],
    medium_gemm: [
      { variantId: "sy_m720_gemm_mr8_nv23_lean", variantMacro: "M720_VARIANT_SY_M720_GEMM_MR8_NV23_LEAN" },
      { variantId: "sy_m720_gemm_mr6_nv23_lean", variantMacro: "M720_VARIANT_SY_M720_GEMM_MR6_NV23_LEAN" },
      { variantId: "sy_m715_gemm_mr8_nv23", variantMacro: "M720_VARIANT_SY_M715_GEMM_MR8_NV23" },
    ],
    fused: [{ variantId: "sy_m711_lean_fused_f" }],
  };

  const evals: M720VariantBuildEvaluation[] = [];
  const admittedSpecialists = {} as M720ExperienceReceipt["admittedSpecialists"];
  const samplesByRegime: Record<M720Regime, TrainSample[]> = {
    small_gemm: [],
    medium_gemm: [],
    small_fused: [],
    medium_fused: [],
  };
  let fusedOracleVerified = true;

  for (const cls of ["small_gemm", "medium_gemm", "fused"] as const) {
    const clsItems = cls === "fused"
      ? trainWorkloads.filter((x) => x.regime === "small_fused" || x.regime === "medium_fused")
      : trainWorkloads.filter((x) => x.regime === cls);
    const clsResults: { ev: M720VariantBuildEvaluation; samples: TrainSample[] }[] = [];

    for (const cand of candidatesByClass[cls]) {
      for (const prof of COMPILE_PROFILES) {
        const outBin = path.join(tmpDir, "eval_" + cls + "_" + cand.variantId + "_" + prof);
        const compiled = compileM720SingleSpecialistBinary({
          specialistClass: cls,
          variantMacro: cand.variantMacro,
          compileProfile: prof,
          outBinPath: outBin,
          host,
        });
        const { bytes } = sha256FileBytes(compiled.binaryPath);

        let bitExactAll = true;
        const deltasPct: number[] = [];
        const diffsMs: number[] = [];
        const samples: TrainSample[] = [];

        for (const item of clsItems) {
          const fi = freeInfo.get(item.w.workloadId)!;
          const candOut = path.join(tmpDir, "cand_" + item.w.workloadId + "_" + cand.variantId + "_" + prof + ".bin");
          // Interleaved 3 paired trials for fair training delta
          const pairBase: number[] = [];
          const pairCand: number[] = [];
          for (let rep = 0; rep < 3; rep++) {
            const firstBase = rep % 2 === 0;
            if (firstBase) {
              pairBase.push(runTimed(fi.bestFreeBin, fi.bestFreeBackend, item.w, fi.refOut).ms);
              const cr = runTimed(compiled.binaryPath, "shiyan_struct", item.w, candOut, cand.variantId);
              if (!cr.ok) bitExactAll = false;
              pairCand.push(cr.ms);
            } else {
              const cr = runTimed(compiled.binaryPath, "shiyan_struct", item.w, candOut, cand.variantId);
              if (!cr.ok) bitExactAll = false;
              pairCand.push(cr.ms);
              pairBase.push(runTimed(fi.bestFreeBin, fi.bestFreeBackend, item.w, fi.refOut).ms);
            }
          }
          if (!verifyAnswerOutput(item.w, candOut)) bitExactAll = false;
          if (cls === "fused" && prof === "O2_LEAN") {
            const oracleOut = path.join(tmpDir, "oracle_" + item.w.workloadId + ".bin");
            runTimed(m711ShiyanBin, "shiyan_struct", item.w, oracleOut, "sy_m711_lean_fused_f");
            if (!verifyAnswerOutput(item.w, candOut) || !verifyAnswerOutput(item.w, oracleOut)) fusedOracleVerified = false;
          }
          pairBase.sort((a, b) => a - b);
          pairCand.sort((a, b) => a - b);
          const bMed = pairBase[1]!;
          const cMed = pairCand[1]!;
          const diff = bMed - cMed;
          const deltaPct = ((cMed - bMed) / Math.max(0.1, bMed)) * 100;
          deltasPct.push(deltaPct);
          diffsMs.push(diff);
          samples.push({
            seed: item.seed,
            workloadId: item.w.workloadId,
            regime: item.regime,
            bestFreeArm: fi.bestFreeArm,
            gflops: m711WorkloadFlops(item.w) / 1e9,
            bestFreeMs: bMed,
            candMs: cMed,
            gainPct: -deltaPct,
            diffMs: diff,
          });
        }

        const meanDeltaPct = r2(deltasPct.reduce((a, x) => a + x, 0) / Math.max(1, deltasPct.length));
        const meanDiffMs = r3(diffsMs.reduce((a, x) => a + x, 0) / Math.max(1, diffsMs.length));
        const score100 = r1(100 * meanDiffMs - compiled.compileAndLinkMs);
        clsResults.push({
          ev: {
            regime: cls === "fused" ? "small_fused" : cls,
            specialistClass: cls,
            variantId: cand.variantId,
            ...(cand.variantMacro ? { variantMacro: cand.variantMacro } : {}),
            compileProfile: prof,
            compileFlags: compiled.compileFlags,
            buildMs: compiled.compileAndLinkMs,
            binaryBytes: bytes,
            trainingSamples: clsItems.length,
            bitExactAll,
            meanDeltaPctVsBestFree: meanDeltaPct,
            meanPairedDiffMs: meanDiffMs,
            fullBuildAwareScore100Ms: score100,
            admitted: false,
            reason: "",
          },
          samples,
        });
      }
    }

    // M718 admission rule: among bit-exact candidates within 1.0pp of the fastest training delta,
    // pick the one with the lowest buildMs.
    const valid = clsResults.filter((x) => x.ev.bitExactAll);
    if (valid.length === 0) throw new Error("No bit-exact candidate for " + cls);
    const fastestDelta = Math.min(...valid.map((x) => x.ev.meanDeltaPctVsBestFree));
    const nearFastest = valid.filter((x) => x.ev.meanDeltaPctVsBestFree <= fastestDelta + 1.0);
    nearFastest.sort((a, b) => a.ev.buildMs - b.ev.buildMs);
    const winner = nearFastest[0]!;

    for (const r of clsResults) {
      const isWin = r === winner;
      const reason = !r.ev.bitExactAll
        ? "Rejected: failed bit-exactness on training seeds"
        : isWin
          ? "Admitted: lowest buildMs among bit-exact candidates within 1.0pp of fastest training delta (build=" +
            r.ev.buildMs + "ms, delta=" + r.ev.meanDeltaPctVsBestFree + "%, fastest=" + fastestDelta + "%)"
          : "Discarded: not lowest-build within 1.0pp of fastest training delta (delta=" +
            r.ev.meanDeltaPctVsBestFree + "%, build=" + r.ev.buildMs + "ms, fastest=" + fastestDelta + "%)";
      evals.push({ ...r.ev, admitted: isWin, reason });
    }

    admittedSpecialists[cls] = {
      variantId: winner.ev.variantId,
      ...(winner.ev.variantMacro ? { variantMacro: winner.ev.variantMacro } : {}),
      compileProfile: winner.ev.compileProfile,
      buildMs: winner.ev.buildMs,
      meanDeltaPctVsBestFree: winner.ev.meanDeltaPctVsBestFree,
      fullBuildAwareScore100Ms: winner.ev.fullBuildAwareScore100Ms,
    };

    for (const s of winner.samples) {
      samplesByRegime[s.regime].push(s);
    }
  }

  // Build final prebuilt binaries ONCE into .cache/m720-prebuilt/
  const prebuiltManifest = buildM720PrebuiltArtifacts({
    admittedSpecialists: {
      small_gemm: admittedSpecialists.small_gemm,
      medium_gemm: admittedSpecialists.medium_gemm,
      fused: admittedSpecialists.fused,
    },
    m718ReferenceTotalBuildMs: m718RefTotalBuildMs,
    host,
  });

  // Fit priors per regime
  const priors: Record<M720Regime, M720BestFreeSkipPrior> = {
    small_gemm: fitPrior("small_gemm", samplesByRegime.small_gemm),
    medium_gemm: fitPrior("medium_gemm", samplesByRegime.medium_gemm),
    small_fused: fitPrior("small_fused", samplesByRegime.small_fused),
    medium_fused: fitPrior("medium_fused", samplesByRegime.medium_fused),
  };

  // 8-fold LOSO CV on GEMM training seeds comparing M718 non-robust mean/SD probe gate vs M720 robust HL+MAD gate
  const gemmFallbackLoso: M720GemmFallbackLosoSummary[] = [];
  for (const regime of ["small_gemm", "medium_gemm"] as const) {
    const cls = regime;
    const entry = prebuiltManifest.byClass[cls];
    const binPath = path.join(process.cwd(), entry.binaryRelPath);
    const items = trainWorkloads.filter((x) => x.regime === regime);

    let positiveAdvantageCount = 0;
    let m718Deployed = 0, m718FalseFallback = 0, m718FalseDeploy = 0, m718NetSum = 0;
    let m720Deployed = 0, m720FalseFallback = 0, m720FalseDeploy = 0, m720NetSum = 0;
    let m720PreSkipped = 0;

    for (const item of items) {
      const fi = freeInfo.get(item.w.workloadId)!;
      // Fit LOSO prior excluding item.seed
      const trainMinusSeed = samplesByRegime[regime].filter((s) => s.seed !== item.seed);
      const losoPrior = fitPrior(regime, trainMinusSeed);
      const thisSample = samplesByRegime[regime].find((s) => s.workloadId === item.w.workloadId)!;
      const preSkip = evalPreProbeSkip(losoPrior, thisSample);

      // Collect 5 interleaved paired probe samples + 5 separate ground-truth paired samples
      const probeDiffs: number[] = [];
      const probeBases: number[] = [];
      const probeOut = path.join(tmpDir, "loso_probe_" + item.w.workloadId + ".bin");
      let allBitExact = true;
      for (let rep = 0; rep < 5; rep++) {
        const firstBase = rep % 2 === 0;
        let bMs = 0, cMs = 0;
        if (firstBase) {
          bMs = runTimed(fi.bestFreeBin, fi.bestFreeBackend, item.w, fi.refOut).ms;
          const cr = runTimed(binPath, "shiyan_struct", item.w, probeOut, entry.variantId);
          cMs = cr.ms;
          if (!cr.ok) allBitExact = false;
        } else {
          const cr = runTimed(binPath, "shiyan_struct", item.w, probeOut, entry.variantId);
          cMs = cr.ms;
          if (!cr.ok) allBitExact = false;
          bMs = runTimed(fi.bestFreeBin, fi.bestFreeBackend, item.w, fi.refOut).ms;
        }
        probeBases.push(bMs);
        probeDiffs.push(bMs - cMs);
      }
      if (!verifyAnswerOutput(item.w, probeOut)) allBitExact = false;

      // Ground truth from 5 separate interleaved pairs
      const gtDiffs: number[] = [];
      for (let rep = 0; rep < 5; rep++) {
        const firstBase = rep % 2 === 1;
        let bMs = 0, cMs = 0;
        if (firstBase) {
          bMs = runTimed(fi.bestFreeBin, fi.bestFreeBackend, item.w, fi.refOut).ms;
          cMs = runTimed(binPath, "shiyan_struct", item.w, probeOut, entry.variantId).ms;
        } else {
          cMs = runTimed(binPath, "shiyan_struct", item.w, probeOut, entry.variantId).ms;
          bMs = runTimed(fi.bestFreeBin, fi.bestFreeBackend, item.w, fi.refOut).ms;
        }
        gtDiffs.push(bMs - cMs);
      }
      gtDiffs.sort((a, b) => a - b);
      const gtDiffMed = gtDiffs[2]!;
      const baseMed = [...probeBases].sort((a, b) => a - b)[2]!;
      const fullBuildNet100 = 100 * gtDiffMed - entry.buildMs;
      const isPositiveAdvantage = gtDiffMed >= 0.03 * baseMed;
      if (isPositiveAdvantage) positiveAdvantageCount++;

      // M718 non-robust mean/SD gate
      const meanD = probeDiffs.reduce((a, x) => a + x, 0) / probeDiffs.length;
      const varD = probeDiffs.reduce((a, x) => a + (x - meanD) * (x - meanD), 0) / Math.max(1, probeDiffs.length - 1);
      const seM718 = Math.max(0.25, Math.sqrt(varD / probeDiffs.length));
      const m718Pass = !preSkip && allBitExact && (meanD - M718_GEMM_PROBE_GATE.uncertaintyZ * seM718 >= 0.03 * baseMed);
      if (m718Pass) {
        m718Deployed++;
        m718NetSum += fullBuildNet100;
        if (!isPositiveAdvantage && gtDiffMed < 0) m718FalseDeploy++;
      } else {
        m718NetSum += -entry.buildMs;
        if (isPositiveAdvantage) m718FalseFallback++;
      }

      // M720 robust HL+MAD gate
      if (preSkip) m720PreSkipped++;
      const g720 = evaluateM720GemmProbeGate({
        isGemm: true,
        allBitExact,
        diffs: probeDiffs,
        baseCoreMs: baseMed,
        noiseFloorPct: 3.0,
      });
      const m720Pass = !preSkip && g720.passed;
      if (m720Pass) {
        m720Deployed++;
        m720NetSum += fullBuildNet100;
        if (!isPositiveAdvantage && gtDiffMed < 0) m720FalseDeploy++;
      } else {
        m720NetSum += preSkip ? -0.15 : -entry.buildMs;
        if (isPositiveAdvantage) m720FalseFallback++;
      }
    }

    gemmFallbackLoso.push({
      regime,
      totalSamples: items.length,
      positiveAdvantageCount,
      m718DeployedCount: m718Deployed,
      m718FalseFallbackCount: m718FalseFallback,
      m718FalseDeployCount: m718FalseDeploy,
      m718MeanFullBuildNet100Ms: r1(m718NetSum / Math.max(1, items.length)),
      m720DeployedCount: m720Deployed,
      m720FalseFallbackCount: m720FalseFallback,
      m720FalseDeployCount: m720FalseDeploy,
      m720MeanFullBuildNet100Ms: r1(m720NetSum / Math.max(1, items.length)),
      m720ClearNoAdvantageSkippedCount: m720PreSkipped,
    });
  }

  const body = {
    milestone: "M720" as const,
    kind: "M720_FULL_BUILD_SPECIALIST_EXPERIENCE" as const,
    builtAtUtc: new Date().toISOString(),
    trainingSeeds: [...M720_TRAINING_SEEDS],
    hostCpuProfile,
    fusedSourceSha256: m720FusedSourceSha(),
    gemmVariantsSourceSha256: m720GemmVariantsSourceSha(),
    fusedOracleVerified,
    variantEvaluations: evals,
    admittedSpecialists,
    prebuiltManifest,
    priors,
    gemmFallbackLoso,
    preProbeRoutingCoreMs: 0.15,
  };
  const receipt: M720ExperienceReceipt = {
    ...body,
    receiptSha256: sha256Canonical(body),
  };

  const outPath = path.join(process.cwd(), M720_EXPERIENCE_RECEIPT_REL_PATH);
  writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");

  console.log("=== M720 EXPERIENCE BUILT ===");
  console.log("Fused oracle verified:", fusedOracleVerified);
  console.log("Total buildMs:", prebuiltManifest.totalBuildMs, "vs M718:", prebuiltManifest.m718ReferenceTotalBuildMs, "reduction:", prebuiltManifest.buildReductionVsM718Ms, "ms (" + prebuiltManifest.buildReductionVsM718Pct + "%)");
  for (const cls of ["small_gemm", "medium_gemm", "fused"] as const) {
    const e = prebuiltManifest.byClass[cls];
    const a = admittedSpecialists[cls];
    console.log("  " + cls + ": " + e.variantId + " [" + e.compileProfile + "] build=" + e.buildMs + "ms delta=" + a.meanDeltaPctVsBestFree + "%");
  }
  console.log("LOSO GEMM fallback:", JSON.stringify(gemmFallbackLoso));
  console.log("Receipt:", M720_EXPERIENCE_RECEIPT_REL_PATH, "sha:", receipt.receiptSha256.slice(0, 16));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
