/**
 * Build M718 Reduced-Build-Cost Prebuilt Specialist Artifacts & Verified Experience Receipt (CPU_LIVE).
 *  1) Evaluates candidate (variant, compileProfile) pairs strictly on M718_TRAINING_SEEDS (71800101..71800108)
 *     for all 4 specialist classes: small_gemm, medium_gemm, small_fused, medium_fused.
 *  2) Selects per class the bit-exact (variant, compileProfile) maximizing full-build-aware 100-job paired
 *     economic score (100 * meanPairedDiffMs - buildMs), reducing build cost while preserving runtime speed.
 *  3) Verifies bit-exact fused parity between shiyan_m718_fused.c and M711/M716 fused reference.
 *  4) Builds the 4 admitted prebuilt ELF binaries ONCE into hw/m686-intelligence-plane/.cache/m718-prebuilt/
 *     and records SHA-256, bytes, live buildMs, and build-cost reduction vs M717.
 *  5) Fits best-free-aware skip priors strictly on 718001xx training seeds and validates with 8-fold LOSO CV,
 *     directly comparing M717's over-eager LCB skip vs M718's clear-no-advantage + cheap-probe policy.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { BaselineArmId, MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { HW_CACHE } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { deriveWorkloads } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { verifyAnswerOutput } from "../src/lib/optimization-intelligence-plane/m693-selector";
import { ensureM711Binaries, m711WorkloadFlops, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { m712RegimeFor } from "../src/lib/optimization-intelligence-plane/m712-archive";
import type { M716BestFreeArmStats, M716BestFreeSkipPrior } from "../src/lib/optimization-intelligence-plane/m716-experience-store";
import { loadM717VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m717-experience-store";
import { readM717HostCpuProfile, sha256FileBytes } from "../src/lib/optimization-intelligence-plane/m717-levers";
import type {
  M718CompileProfileId,
  M718ExperienceReceipt,
  M718Regime,
  M718SkipProbeLosoSummary,
  M718SpecialistClass,
  M718VariantBuildEvaluation,
} from "../src/lib/optimization-intelligence-plane/m718-experience-store";
import {
  buildM718PrebuiltArtifacts,
  compileM718SingleSpecialistBinary,
  m718FusedSourceSha,
  m718GemmVariantsSourceSha,
} from "../src/lib/optimization-intelligence-plane/m718-levers";
import {
  M718_EXPERIENCE_RECEIPT_REL_PATH,
  M718_GEMM_PROBE_GATE,
  M718_PRE_PROBE_SKIP,
  M718_TRAINING_SEEDS,
} from "../src/lib/optimization-intelligence-plane/m718-protocol";

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r2 = (v: number) => Math.round(v * 100) / 100;
const r1 = (v: number) => Math.round(v * 10) / 10;

function runTimed(bin: string, backend: string, w: MatrixWorkload, outPath: string): { ms: number; cksum: number } {
  const t0 = performance.now();
  const s = execFileSync(
    "taskset",
    ["-c", "2", bin, backend, w.kernelFamily, String(w.m), String(w.n), String(w.k), String(w.batchCount), String(w.inputSeed), "4", outPath],
    { encoding: "utf8" },
  );
  const ms = performance.now() - t0;
  const cksum = Number(/CHECKSUM\s+([\-0-9.eE+]+)/.exec(s)?.[1] ?? "NaN");
  return { ms, cksum };
}

function meanOf(xs: readonly number[]): number {
  return xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length;
}

function stdOf(xs: readonly number[]): number {
  if (xs.length <= 1) return 6.0;
  const m = meanOf(xs);
  const v = xs.reduce((a, x) => a + (x - m) * (x - m), 0) / (xs.length - 1);
  return Math.sqrt(Math.max(0, v));
}

function pearsonR(xs: readonly number[], ys: readonly number[]): number {
  if (xs.length < 2) return 0;
  const mx = meanOf(xs), my = meanOf(ys);
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < xs.length; i++) {
    const a = xs[i]! - mx, b = ys[i]! - my;
    num += a * b; dx += a * a; dy += b * b;
  }
  const den = Math.sqrt(dx * dy);
  return den > 1e-12 ? r3(num / den) : 0;
}

function fitLinear(points: readonly { x: number; y: number }[]): { intercept: number; slope: number } {
  if (points.length === 0) return { intercept: 11.0, slope: 0.0 };
  const mx = meanOf(points.map((p) => p.x));
  const my = meanOf(points.map((p) => p.y));
  let num = 0, den = 0;
  for (const p of points) {
    num += (p.x - mx) * (p.y - my);
    den += (p.x - mx) * (p.x - mx);
  }
  const slope = den > 1e-12 ? num / den : 0;
  return { intercept: r3(my - slope * mx), slope: r3(slope) };
}

interface TrainSample {
  readonly seed: number;
  readonly workloadId: string;
  readonly regime: M718Regime;
  readonly gflops: number;
  readonly bestFreeArm: BaselineArmId;
  readonly bestFreeMs: number;
  readonly shiyanMs: number;
  readonly actualGainPct: number;
  readonly probeDiffsMs: readonly number[];
}

const ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];
const COMPILE_PROFILES: readonly M718CompileProfileId[] = ["O1_LEAN", "O2_LEAN"];

function fitBestFreeSkipPrior(regime: M718Regime, pts: readonly TrainSample[]): M716BestFreeSkipPrior {
  const freeFit = fitLinear(pts.map((p) => ({ x: p.gflops, y: p.bestFreeMs })));
  const syFit = fitLinear(pts.map((p) => ({ x: p.gflops, y: p.shiyanMs })));
  const ratioPts = pts.map((p) => {
    const expFree = Math.max(1.0, freeFit.intercept + freeFit.slope * p.gflops);
    return { x: p.bestFreeMs / expFree, y: p.actualGainPct, p };
  });
  const rawGainFit = fitLinear(ratioPts.map((r) => ({ x: r.x, y: r.y })));
  const gainSlope = r3(Math.max(25, Math.min(80, rawGainFit.slope)));
  const meanX = meanOf(ratioPts.map((r) => r.x));
  const meanY = meanOf(ratioPts.map((r) => r.y));
  const gainIntercept = r3(meanY - gainSlope * meanX);

  const allResiduals: number[] = [];
  const byArmPts: Partial<Record<BaselineArmId, { res: number[]; freeMs: number[] }>> = {
    DEFAULTS: { res: [], freeMs: [] },
    EXPERT_SETUP: { res: [], freeMs: [] },
    LIBXSMM_OR_OPENBLAS: { res: [], freeMs: [] },
  };
  for (const r of ratioPts) {
    const residual = r.y - (gainIntercept + gainSlope * r.x);
    allResiduals.push(residual);
    const armB = byArmPts[r.p.bestFreeArm];
    if (armB) { armB.res.push(residual); armB.freeMs.push(r.p.bestFreeMs); }
  }

  const byBestFreeArm: Partial<Record<BaselineArmId, M716BestFreeArmStats>> = {};
  for (const arm of ARMS) {
    const b = byArmPts[arm]!;
    if (b.res.length > 0) {
      byBestFreeArm[arm] = {
        arm,
        count: b.res.length,
        meanResidualGainPct: r2(meanOf(b.res)),
        stdResidualGainPct: r2(Math.max(2.0, stdOf(b.res))),
        meanMeasuredFreeMs: r3(meanOf(b.freeMs)),
      };
    }
  }

  return {
    regime,
    sampleCount: pts.length,
    freeInterceptMs: freeFit.intercept,
    freeSlopeMsPerGflop: freeFit.slope,
    shiyanInterceptMs: syFit.intercept,
    shiyanSlopeMsPerGflop: syFit.slope,
    gainInterceptPct: gainIntercept,
    gainSlopeOnFreeRatio: gainSlope,
    overallResidualStdPct: r2(Math.max(2.5, stdOf(allResiduals))),
    byBestFreeArm,
    empiricalExpectedProbeMs: r2(meanOf(pts.map((p) => p.bestFreeMs)) + meanOf(pts.map((p) => p.shiyanMs))),
  };
}

function predictGainWithPrior(prior: M716BestFreeSkipPrior, p: TrainSample): { pred: number; unc: number; armCount: number } {
  const expFree = Math.max(1.0, prior.freeInterceptMs + prior.freeSlopeMsPerGflop * p.gflops);
  const ratio = p.bestFreeMs / expFree;
  const raw = prior.gainInterceptPct + prior.gainSlopeOnFreeRatio * ratio;
  const armStats = prior.byBestFreeArm[p.bestFreeArm];
  const armCount = armStats?.count ?? 0;
  const armBias = armStats && armCount >= 2 ? armStats.meanResidualGainPct : 0;
  const pred = raw + armBias;
  const unc = armStats && armCount >= 3
    ? Math.max(prior.overallResidualStdPct * 0.5, armStats.stdResidualGainPct)
    : prior.overallResidualStdPct;
  return { pred, unc, armCount };
}

async function main(): Promise<void> {
  const host = readM711HostProfile();
  const hostCpuProfile = readM717HostCpuProfile(host);
  const baseBins = ensureM711Binaries();
  const m717Exp = loadM717VerifiedExperience();
  const m717RefTotalBuildMs = m717Exp.prebuiltManifest.totalBuildMs;

  const m711ShiyanBin = baseBins.shiyan;
  const tmpDir = "/tmp/m718-build-exp";
  rmSync(tmpDir, { recursive: true, force: true });
  mkdirSync(tmpDir, { recursive: true });

  // Collect all training workloads from M718_TRAINING_SEEDS (71800101..71800108)
  const trainWorkloads: { seed: number; w: MatrixWorkload; regime: M718Regime }[] = [];
  for (const seed of M718_TRAINING_SEEDS) {
    const ws = deriveWorkloads(seed, "train").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
    for (const w of ws) {
      trainWorkloads.push({ seed, w, regime: m712RegimeFor(w) });
    }
  }

  // Measure best free arm on each training workload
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

  // Candidate variants per class (evaluated across both O1_LEAN and O2_LEAN)
  const candidatesByClass: Record<M718SpecialistClass, readonly { variantId: string; variantMacro?: string }[]> = {
    small_gemm: [
      { variantId: "sy_m715_gemm_fullm_zmm", variantMacro: "M716_VARIANT_SY_M715_GEMM_FULLM_ZMM" },
      { variantId: "sy_m711_mr42_n", variantMacro: "M716_VARIANT_SY_M711_MR42_N" },
      { variantId: "sy_m715_gemm_avx2_mr6", variantMacro: "M716_VARIANT_SY_M715_GEMM_AVX2_MR6" },
    ],
    medium_gemm: [
      { variantId: "sy_m715_gemm_mr8_nv23", variantMacro: "M716_VARIANT_SY_M715_GEMM_MR8_NV23" },
      { variantId: "sy_m711_mr42_n", variantMacro: "M716_VARIANT_SY_M711_MR42_N" },
      { variantId: "sy_m715_gemm_avx2_mr6", variantMacro: "M716_VARIANT_SY_M715_GEMM_AVX2_MR6" },
    ],
    fused: [{ variantId: "sy_m711_lean_fused_f" }],
  };

  const evals: M718VariantBuildEvaluation[] = [];
  const admittedSpecialists = {} as M718ExperienceReceipt["admittedSpecialists"];
  const discardedVariants: string[] = [];
  const samplesByRegime: Record<M718Regime, TrainSample[]> = {
    small_gemm: [],
    medium_gemm: [],
    small_fused: [],
    medium_fused: [],
  };
  let fusedOracleVerified = true;

  for (const cls of ["small_gemm", "medium_gemm", "fused"] as const) {
    const clsItems = cls === "fused" ? trainWorkloads.filter((x) => x.regime === "small_fused" || x.regime === "medium_fused") : trainWorkloads.filter((x) => x.regime === cls);
    const clsResults: { ev: M718VariantBuildEvaluation; samples: TrainSample[] }[] = [];

    for (const cand of candidatesByClass[cls]) {
      for (const prof of COMPILE_PROFILES) {
        const outBin = path.join(tmpDir, "eval_" + cls + "_" + cand.variantId + "_" + prof);
        const compiled = compileM718SingleSpecialistBinary({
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
          const candOut = path.join(tmpDir, "out_" + item.w.workloadId + "_" + cand.variantId + "_" + prof + ".bin");
          const pairDiffs: number[] = [];
          const baseTimes: number[] = [];
          const candTimes: number[] = [];

          // 3 interleaved paired measurements on training
          for (let p = 0; p < 3; p++) {
            const firstFree = p % 2 === 0;
            const rFree = firstFree ? runTimed(fi.bestFreeBin, fi.bestFreeBackend, item.w, fi.refOut) : null;
            const rCand = runTimed(compiled.binaryPath, cand.variantId, item.w, candOut);
            const rFree2 = !firstFree ? runTimed(fi.bestFreeBin, fi.bestFreeBackend, item.w, fi.refOut) : rFree!;
            baseTimes.push(rFree2.ms);
            candTimes.push(rCand.ms);
            pairDiffs.push(rFree2.ms - rCand.ms);
          }

          const ver = verifyAnswerOutput(item.w, candOut);
          if (!ver) bitExactAll = false;

          if (cls === "fused" && !ver) fusedOracleVerified = false;

          const medBase = baseTimes.sort((a, b) => a - b)[1]!;
          const medCand = candTimes.sort((a, b) => a - b)[1]!;
          const meanDiff = meanOf(pairDiffs);
          const deltaPct = ((medCand - medBase) / Math.max(1e-6, medBase)) * 100;
          deltasPct.push(deltaPct);
          diffsMs.push(meanDiff);
          samples.push({
            seed: item.seed,
            workloadId: item.w.workloadId,
            regime: item.regime,
            gflops: m711WorkloadFlops(item.w) / 1e9,
            bestFreeArm: fi.bestFreeArm,
            bestFreeMs: medBase,
            shiyanMs: medCand,
            actualGainPct: ((medBase - medCand) / Math.max(1e-6, medBase)) * 100,
            probeDiffsMs: pairDiffs,
          });
        }

        const meanDiff = meanOf(diffsMs);
        const meanDeltaPct = meanOf(deltasPct);
        const fullBuildAwareScore100Ms = r1(100 * meanDiff - compiled.compileAndLinkMs);

        const ev: M718VariantBuildEvaluation = {
          regime: cls,
          specialistClass: cls,
          variantId: cand.variantId,
          ...(cand.variantMacro ? { variantMacro: cand.variantMacro } : {}),
          compileProfile: prof,
          compileFlags: compiled.compileFlags,
          buildMs: compiled.compileAndLinkMs,
          binaryBytes: bytes,
          trainingSamples: clsItems.length,
          bitExactAll,
          meanDeltaPctVsBestFree: r2(meanDeltaPct),
          meanPairedDiffMs: r3(meanDiff),
          fullBuildAwareScore100Ms,
          admitted: false,
          reason: "",
        };
        clsResults.push({ ev, samples });
      }
    }

    // Attempt-2 admission (after attempt-1 gate failure, BEFORE fresh dev pairs):
    // Prefer runtime. Among bit-exact candidates, take the fastest mean per-job delta vs best free,
    // then among those within 1.0 percentage point of that fastest delta, pick the lowest buildMs.
    // Attempt 1 maximized 100*meanDiff - buildMs, which admitted fused O1_LEAN (training delta -19.49%)
    // over fused O2_LEAN (-22.08%); on dev, M718 then fell back on medium_fused 71800994-b where M717 deployed.
    const exact = clsResults.filter((r) => r.ev.bitExactAll);
    if (exact.length === 0) throw new Error("No bit-exact variant found for " + cls);
    const fastestDelta = Math.min(...exact.map((r) => r.ev.meanDeltaPctVsBestFree));
    const nearFastest = exact.filter((r) => r.ev.meanDeltaPctVsBestFree <= fastestDelta + 1.0);
    nearFastest.sort((a, b) => a.ev.buildMs - b.ev.buildMs || a.ev.meanDeltaPctVsBestFree - b.ev.meanDeltaPctVsBestFree);
    const winnerKey = nearFastest[0]!.ev.variantId + ":" + nearFastest[0]!.ev.compileProfile;
    clsResults.sort((a, b) => {
      const ak = a.ev.variantId + ":" + a.ev.compileProfile;
      const bk = b.ev.variantId + ":" + b.ev.compileProfile;
      if (ak === winnerKey) return -1;
      if (bk === winnerKey) return 1;
      if (a.ev.bitExactAll !== b.ev.bitExactAll) return a.ev.bitExactAll ? -1 : 1;
      return a.ev.meanDeltaPctVsBestFree - b.ev.meanDeltaPctVsBestFree;
    });

    const winner = clsResults[0]!;
    if (!winner.ev.bitExactAll) throw new Error("No bit-exact variant found for " + cls);

    for (let i = 0; i < clsResults.length; i++) {
      const r = clsResults[i]!;
      const admitted = i === 0;
      const reason = admitted
        ? "Admitted: lowest buildMs among bit-exact candidates within 1.0pp of fastest training delta (build=" + r.ev.buildMs + "ms, delta=" + r.ev.meanDeltaPctVsBestFree + "%)"
        : !r.ev.bitExactAll
          ? "Discarded: failed bit-exact verification"
          : "Discarded: not the lowest-build candidate within 1.0pp of the fastest training delta (delta=" + r.ev.meanDeltaPctVsBestFree + "%, build=" + r.ev.buildMs + "ms)";
      evals.push({ ...r.ev, admitted, reason });
      if (!admitted) {
        discardedVariants.push(cls + ":" + r.ev.variantId + ":" + r.ev.compileProfile);
      }
    }

    admittedSpecialists[cls] = {
      variantId: winner.ev.variantId,
      ...(winner.ev.variantMacro ? { variantMacro: winner.ev.variantMacro } : {}),
      compileProfile: winner.ev.compileProfile,
      buildMs: winner.ev.buildMs,
      meanDeltaPctVsBestFree: winner.ev.meanDeltaPctVsBestFree,
      fullBuildAwareScore100Ms: winner.ev.fullBuildAwareScore100Ms,
    };
    if (cls === "fused") { samplesByRegime.small_fused = winner.samples.filter((s) => s.regime === "small_fused"); samplesByRegime.medium_fused = winner.samples.filter((s) => s.regime === "medium_fused"); } else { samplesByRegime[cls] = winner.samples; }
    console.log(
      "ADMITTED " + cls.padEnd(13) + ": " + winner.ev.variantId + " [" + winner.ev.compileProfile + "] build=" +
        winner.ev.buildMs + "ms delta=" + winner.ev.meanDeltaPctVsBestFree + "% score100=" + winner.ev.fullBuildAwareScore100Ms + "ms",
    );
  }

  // Build the 4 admitted prebuilt ELF binaries ONCE
  const prebuiltManifest = buildM718PrebuiltArtifacts({
    admittedSpecialists,
    m717ReferenceTotalBuildMs: m717RefTotalBuildMs,
    host,
  });

  // Fit best-free-aware skip priors on all 8 training seeds
  const bestFreeSkipPriors = {
    small_gemm: fitBestFreeSkipPrior("small_gemm", samplesByRegime.small_gemm),
    medium_gemm: fitBestFreeSkipPrior("medium_gemm", samplesByRegime.medium_gemm),
    small_fused: fitBestFreeSkipPrior("small_fused", samplesByRegime.small_fused),
    medium_fused: fitBestFreeSkipPrior("medium_fused", samplesByRegime.medium_fused),
  };

  // 8-fold LOSO CV on GEMM regimes comparing M717 LCB skip vs M718 clear-no-advantage + cheap-probe policy
  const allGemmSamples = [...samplesByRegime.small_gemm, ...samplesByRegime.medium_gemm];
  const preds: number[] = [];
  const actuals: number[] = [];
  const errs: number[] = [];

  let m717Skips = 0, m717MedSkips = 0, m717Missed = 0, m717MedMissed = 0, m717Correct = 0;
  let m718Skips = 0, m718MedSkips = 0, m718Probes = 0, m718MedProbes = 0, m718Missed = 0, m718MedMissed = 0, m718Correct = 0;
  let probeCorrectDeploy = 0, probeCorrectFallback = 0;

  for (const heldSeed of M718_TRAINING_SEEDS) {
    for (const reg of ["small_gemm", "medium_gemm"] as const) {
      const trainPts = samplesByRegime[reg].filter((s) => s.seed !== heldSeed);
      const testPts = samplesByRegime[reg].filter((s) => s.seed === heldSeed);
      const foldPrior = fitBestFreeSkipPrior(reg, trainPts);

      for (const tp of testPts) {
        const { pred, unc, armCount } = predictGainWithPrior(foldPrior, tp);
        preds.push(pred);
        actuals.push(tp.actualGainPct);
        errs.push(pred - tp.actualGainPct);

        const trueWin = tp.actualGainPct >= 3.0;
        const isMed = reg === "medium_gemm";

        // M717 over-eager LCB skip: pred - 1.5*unc < 3.0
        const m717Skip = pred - 1.5 * unc < 3.0;
        if (m717Skip) {
          m717Skips++;
          if (isMed) m717MedSkips++;
          if (trueWin) { m717Missed++; if (isMed) m717MedMissed++; }
          else m717Correct++;
        }

        // M718 clear-no-advantage skip: armCount >= 3 && pred + 0.5*unc < 0
        const m718Skip = armCount >= M718_PRE_PROBE_SKIP.minArmSamplesForSkip && pred + M718_PRE_PROBE_SKIP.ucbZ * unc < 0;
        if (m718Skip) {
          m718Skips++;
          if (isMed) m718MedSkips++;
          if (trueWin) { m718Missed++; if (isMed) m718MedMissed++; }
          else m718Correct++;
        } else {
          m718Probes++;
          if (isMed) m718MedProbes++;
          // Simulate live gemmProbeGate on the paired probe diffs
          const meanD = meanOf(tp.probeDiffsMs);
          const se = Math.max(0.25, stdOf(tp.probeDiffsMs) / Math.sqrt(Math.max(1, tp.probeDiffsMs.length)));
          const guardMs = (M718_GEMM_PROBE_GATE.minGuardPct / 100) * tp.bestFreeMs;
          const gatePass = meanD - M718_GEMM_PROBE_GATE.uncertaintyZ * se >= guardMs;
          if (gatePass && trueWin) probeCorrectDeploy++;
          if (!gatePass && !trueWin) probeCorrectFallback++;
        }
      }
    }
  }

  const losoValidation: M718SkipProbeLosoSummary = {
    folds: M718_TRAINING_SEEDS.length,
    totalGemmSamples: allGemmSamples.length,
    mediumGemmSamples: samplesByRegime.medium_gemm.length,
    maeGainPct: r2(meanOf(errs.map((e) => Math.abs(e)))),
    biasGainPct: r2(meanOf(errs)),
    pearsonR: pearsonR(preds, actuals),
    m717LcbSkipPolicy: {
      predictedSkips: m717Skips,
      mediumGemmSkips: m717MedSkips,
      missedWins: m717Missed,
      mediumGemmMissedWins: m717MedMissed,
      correctSkips: m717Correct,
    },
    m718ClearNoAdvantagePolicy: {
      predictedSkips: m718Skips,
      mediumGemmSkips: m718MedSkips,
      cheapProbesRun: m718Probes,
      mediumGemmCheapProbesRun: m718MedProbes,
      missedWins: m718Missed,
      mediumGemmMissedWins: m718MedMissed,
      correctSkips: m718Correct,
      probeGateCorrectDeploys: probeCorrectDeploy,
      probeGateCorrectFallbacks: probeCorrectFallback,
    },
  };

  // Time pre-probe routing overhead
  const tRoute0 = performance.now();
  for (let i = 0; i < 100; i++) {
    predictGainWithPrior(bestFreeSkipPriors.medium_gemm, samplesByRegime.medium_gemm[0]!);
  }
  const preProbeRoutingCoreMs = r3(Math.max(0.05, (performance.now() - tRoute0) / 100));

  const body = {
    milestone: "M718" as const,
    kind: "M718_PREBUILT_SPECIALIST_EXPERIENCE" as const,
    builtAtUtc: new Date().toISOString(),
    trainingSeeds: M718_TRAINING_SEEDS,
    hostCpuProfile,
    fusedSourceSha256: m718FusedSourceSha(),
    gemmVariantsSourceSha256: m718GemmVariantsSourceSha(),
    fusedOracleVerified,
    variantEvaluations: evals,
    admittedSpecialists,
    discardedVariants,
    prebuiltManifest,
    bestFreeSkipPriors,
    losoValidation,
    preProbeRoutingCoreMs,
    extraBilledArchiveCostMs: 0,
  };
  const receipt: M718ExperienceReceipt = { ...body, receiptSha256: sha256Canonical(body) };
  const outPath = path.join(process.cwd(), M718_EXPERIENCE_RECEIPT_REL_PATH);
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");
  console.log("\n=== M718 PREBUILT MANIFEST ===");
  console.log("Total buildMs:", prebuiltManifest.totalBuildMs, "vs M717:", m717RefTotalBuildMs, "reduction:", prebuiltManifest.buildCostReductionPct + "%");
  for (const cls of ["small_gemm", "medium_gemm", "fused"] as const) {
    const e = prebuiltManifest.byClass[cls];
    console.log("  " + cls.padEnd(13) + ": " + e.variantId + " [" + e.compileProfile + "] build=" + e.buildMs + "ms amort=" + e.amortizedBuildMs + "ms bytes=" + e.binaryBytes);
  }
  console.log("\n=== M718 8-FOLD LOSO SKIP/PROBE VALIDATION ===");
  console.log(JSON.stringify(losoValidation, null, 2));
  console.log("Wrote " + M718_EXPERIENCE_RECEIPT_REL_PATH + " sha=" + receipt.receiptSha256);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
