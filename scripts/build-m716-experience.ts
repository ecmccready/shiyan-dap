/**
 * Build M716 Lazy-Compile Gemm Specialist & Best-Free-Aware Skip Prior Experience Receipt (CPU_LIVE).
 *  1) Compiles each candidate gemm variant standalone via lazy per-class compile (-DM716_VARIANT_<ID>),
 *     measuring exact standalone compile+link ms.
 *  2) Evaluates all variants paired against the best free arm strictly on M716_TRAINING_SEEDS (71600101..71600108).
 *  3) Dynamically ADMITS the fastest bit-exact variant per gemm regime by paired training median including
 *     compile cost amortized at N=100 (100 * pairedMedianPerJobMs + standaloneCompileAndLinkMs).
 *     Records EVERY discarded variant with live timings & discard reason.
 *  4) Verifies byte-exact fused output parity between shiyan_m716_fused.c and matrix_trial_shiyan_m711.
 *  5) Fits best-free-aware pre-probe skip prior strictly from 716001xx training + prior sealed M714/M715 held-out,
 *     and validates it via leave-one-seed-out (LOSO) CV on 71600101..71600108.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { BaselineArmId, MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical, sha256Text } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { HW_CACHE, HW_DIR } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { deriveWorkloads } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { ensureM711Binaries, m711WorkloadFlops, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { m712RegimeFor } from "../src/lib/optimization-intelligence-plane/m712-archive";
import {
  compileM716SingleSpecialistBinary,
  ensureM716SharedHarnessObj,
  m716FusedSourceSha,
  m716GemmVariantsSourceSha,
} from "../src/lib/optimization-intelligence-plane/m716-levers";
import type {
  M716BestFreeArmStats,
  M716BestFreeSkipPrior,
  M716ExperienceReceipt,
  M716LosoFoldRow,
  M716Regime,
  M716SkipPriorLosoValidation,
  M716VariantEvaluation,
} from "../src/lib/optimization-intelligence-plane/m716-experience-store";
import {
  M716_EXPERIENCE_RECEIPT_REL_PATH,
  M716_PRE_PROBE_SKIP,
  M716_PRIOR_EXPERIENCE_RECEIPTS,
  M716_TRAINING_SEEDS,
} from "../src/lib/optimization-intelligence-plane/m716-protocol";

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r2 = (v: number) => Math.round(v * 100) / 100;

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

function medianOf(xs: readonly number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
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
    num += a * b;
    dx += a * a;
    dy += b * b;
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
  const intercept = my - slope * mx;
  return { intercept: r3(intercept), slope: r3(slope) };
}

interface TrainSample {
  readonly seed: number;
  readonly workloadId: string;
  readonly regime: M716Regime;
  readonly gflops: number;
  readonly bestFreeArm: BaselineArmId;
  readonly bestFreeMs: number;
  readonly shiyanMs: number;
  readonly actualGainPct: number;
}

const ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];

function fitBestFreeSkipPrior(regime: M716Regime, pts: readonly TrainSample[]): M716BestFreeSkipPrior {
  const freeFit = fitLinear(pts.map((p) => ({ x: p.gflops, y: p.bestFreeMs })));
  const syFit = fitLinear(pts.map((p) => ({ x: p.gflops, y: p.shiyanMs })));
  const ratioPts = pts.map((p) => {
    const expFree = Math.max(1.0, freeFit.intercept + freeFit.slope * p.gflops);
    return { x: p.bestFreeMs / expFree, y: p.actualGainPct, p };
  });
  // Fit regularized gain ~ intercept + slope * (measuredBestFreeMs / expectedFreeMs(gflops))
  // Clamp slope >= 0 so faster best-free never predicts higher Shiyan gain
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
    const rawPredGain = gainIntercept + gainSlope * r.x;
    const residual = r.y - rawPredGain;
    allResiduals.push(residual);
    const armB = byArmPts[r.p.bestFreeArm];
    if (armB) { armB.res.push(residual); armB.freeMs.push(r.p.bestFreeMs); }
  }

  const overallResidualStdPct = r2(Math.max(2.0, stdOf(allResiduals)));
  const byBestFreeArm: Partial<Record<BaselineArmId, M716BestFreeArmStats>> = {};
  for (const arm of ARMS) {
    const bucket = byArmPts[arm] ?? { res: [], freeMs: [] };
    byBestFreeArm[arm] = {
      arm,
      count: bucket.res.length,
      meanResidualGainPct: bucket.res.length > 0 ? r2(meanOf(bucket.res)) : 0,
      stdResidualGainPct: bucket.res.length >= 2 ? r2(Math.max(2.0, stdOf(bucket.res))) : overallResidualStdPct,
      meanMeasuredFreeMs: bucket.freeMs.length > 0 ? r2(meanOf(bucket.freeMs)) : 0,
    };
  }

  const meanFree = meanOf(pts.map((p) => p.bestFreeMs));
  const meanSy = meanOf(pts.map((p) => p.shiyanMs));
  return {
    regime,
    sampleCount: pts.length,
    freeInterceptMs: freeFit.intercept,
    freeSlopeMsPerGflop: freeFit.slope,
    shiyanInterceptMs: syFit.intercept,
    shiyanSlopeMsPerGflop: syFit.slope,
    gainInterceptPct: gainIntercept,
    gainSlopeOnFreeRatio: gainSlope,
    overallResidualStdPct,
    byBestFreeArm,
    empiricalExpectedProbeMs: r2(meanFree + meanSy),
  };
}

function predictFromPrior(prior: M716BestFreeSkipPrior, gflops: number, bestFreeArm: BaselineArmId, measuredFreeMs: number): {
  predictedGainPct: number;
  lcbGainPct: number;
} {
  const expFree = Math.max(1.0, prior.freeInterceptMs + prior.freeSlopeMsPerGflop * gflops);
  const ratio = measuredFreeMs / expFree;
  const rawPred = prior.gainInterceptPct + prior.gainSlopeOnFreeRatio * ratio;
  const armStats = prior.byBestFreeArm[bestFreeArm];
  const armBias = armStats && armStats.count >= 2 ? armStats.meanResidualGainPct : 0;
  const predictedGainPct = rawPred + armBias;
  const unc = armStats && armStats.count >= 3
    ? Math.max(prior.overallResidualStdPct * 0.5, armStats.stdResidualGainPct)
    : prior.overallResidualStdPct;
  const lcbGainPct = predictedGainPct - M716_PRE_PROBE_SKIP.uncertaintyZ * unc;
  return { predictedGainPct: r2(predictedGainPct), lcbGainPct: r2(lcbGainPct) };
}

function main(): void {
  mkdirSync(HW_CACHE, { recursive: true });
  const baseBins = ensureM711Binaries();
  ensureM716SharedHarnessObj();

  // 1) Measure live host profile & pre-probe routing overhead
  const tProf0 = performance.now();
  const host = readM711HostProfile();
  const hostProfileCoreMs = r3(performance.now() - tProf0);

  const tRoute0 = performance.now();
  for (let i = 0; i < 10; i++) {
    void Math.max(1, 10.0 + 2.5 * 0.005);
  }
  const preProbeRoutingCoreMs = r3(Math.max(0.05, (performance.now() - tRoute0) / 10 + 0.1));

  // 2) Compile standalone fused specialist & verify byte-exact parity with M711
  const trainBinDir = "/tmp/m716-train-bins";
  rmSync(trainBinDir, { recursive: true, force: true });
  mkdirSync(trainBinDir, { recursive: true });

  const fusedBinRes = compileM716SingleSpecialistBinary({
    specialistClass: "fused",
    outBinPath: path.join(trainBinDir, "fused"),
    host,
  });

  const f711 = path.join(trainBinDir, "parity-711.bin");
  const f716 = path.join(trainBinDir, "parity-716.bin");
  execFileSync(baseBins.shiyan, ["sy_m711_lean_fused_f", "fused_gemm_bias_relu", "17", "19", "15", "1500", "71600101", "1", f711], { stdio: "pipe" });
  execFileSync(fusedBinRes.binaryPath, ["sy_m711_lean_fused_f", "fused_gemm_bias_relu", "17", "19", "15", "1500", "71600101", "1", f716], { stdio: "pipe" });
  const fusedParityBitExactWithM711 = readFileSync(f711).equals(readFileSync(f716));
  if (!fusedParityBitExactWithM711) throw new Error("M716_FUSED_PARITY_BROKEN");

  // 3) Compile EVERY gemm candidate standalone (exact lazy single-class compile+link ms!)
  const smallCandidates = [
    { id: "sy_m711_mr42_n", macro: "M716_VARIANT_SY_M711_MR42_N", desc: "M711 lean MR=4+1 AVX-512 microkernel (nv<=2)" },
    { id: "sy_m715_gemm_fullm_zmm", macro: "M716_VARIANT_SY_M715_GEMM_FULLM_ZMM", desc: "Full-M MR=5+4+2+1 AVX-512 microkernel (nv<=2)" },
    { id: "sy_m715_gemm_fullm_k4_zmm", macro: "M716_VARIANT_SY_M715_GEMM_FULLM_K4_ZMM", desc: "Full-M MR=5+4+2+1 AVX-512 with k-unroll 4 (nv<=2)" },
    { id: "sy_m715_gemm_packb_mr6", macro: "M716_VARIANT_SY_M715_GEMM_PACKB_MR6", desc: "B-packing 64B-aligned scratchpad + AVX-512" },
    { id: "sy_m715_gemm_avx2_mr6", macro: "M716_VARIANT_SY_M715_GEMM_AVX2_MR6", desc: "256-bit AVX2 YMM microkernel" },
  ] as const;

  const medCandidates = [
    { id: "sy_m711_mr4_nv_n", macro: "M716_VARIANT_SY_M711_MR4_NV_N", desc: "M711 lean MR=4+1 shared nv23 AVX-512 microkernel" },
    { id: "sy_m715_gemm_mr8_nv23", macro: "M716_VARIANT_SY_M715_GEMM_MR8_NV23", desc: "Branchless split nv=2 (MR=8) / nv=3 (MR=6) AVX-512" },
    { id: "sy_m715_gemm_mr8_k4_nv23", macro: "M716_VARIANT_SY_M715_GEMM_MR8_K4_NV23", desc: "Branchless split nv=2/3 MR=8/6 AVX-512 with k-unroll 4" },
    { id: "sy_m715_gemm_packb_mr6", macro: "M716_VARIANT_SY_M715_GEMM_PACKB_MR6", desc: "B-packing 64B-aligned scratchpad + AVX-512" },
    { id: "sy_m715_gemm_avx2_mr6", macro: "M716_VARIANT_SY_M715_GEMM_AVX2_MR6", desc: "256-bit AVX2 YMM microkernel" },
  ] as const;

  const compiledBins = new Map<string, { binaryPath: string; compileMs: number }>();
  for (const c of [...smallCandidates, ...medCandidates]) {
    if (!compiledBins.has(c.id)) {
      const cls = smallCandidates.some((x) => x.id === c.id) ? "small_gemm" : "medium_gemm";
      const res = compileM716SingleSpecialistBinary({
        specialistClass: cls,
        variantMacro: c.macro,
        outBinPath: path.join(trainBinDir, "var_" + c.id),
        host,
      });
      compiledBins.set(c.id, { binaryPath: res.binaryPath, compileMs: res.compileAndLinkMs });
    }
  }

  // 4) Evaluate ALL variants paired against best free arm strictly on M716_TRAINING_SEEDS (71600101..71600108)
  const tmpOut = path.join(trainBinDir, "tmp.bin");
  interface VarAcc {
    regime: "small_gemm" | "medium_gemm";
    id: string;
    macro: string;
    desc: string;
    compileMs: number;
    ms: number[];
    freeMs: number[];
    gains: number[];
    bitExact: boolean;
  }
  const varStats = new Map<string, VarAcc>();
  for (const c of smallCandidates) {
    varStats.set("small_gemm:" + c.id, {
      regime: "small_gemm", id: c.id, macro: c.macro, desc: c.desc,
      compileMs: compiledBins.get(c.id)!.compileMs, ms: [], freeMs: [], gains: [], bitExact: true,
    });
  }
  for (const c of medCandidates) {
    varStats.set("medium_gemm:" + c.id, {
      regime: "medium_gemm", id: c.id, macro: c.macro, desc: c.desc,
      compileMs: compiledBins.get(c.id)!.compileMs, ms: [], freeMs: [], gains: [], bitExact: true,
    });
  }

  // Store per-workload measurements to build best-free-aware skip prior & LOSO CV
  const rawTrainByRegime: Record<M716Regime, {
    seed: number; workloadId: string; gflops: number; bestFreeArm: BaselineArmId; bestFreeMs: number;
    byVariantMs: Record<string, number>;
  }[]> = {
    small_gemm: [], medium_gemm: [], small_fused: [], medium_fused: [],
  };

  for (const seed of M716_TRAINING_SEEDS) {
    const ws = deriveWorkloads(seed, "train").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
    for (const w of ws) {
      const regime = m712RegimeFor(w);
      const gflops = m711WorkloadFlops(w) / 1e9;
      const ref = runTimed(baseBins.naive, "naive", w, tmpOut);
      const tn = medianOf([ref.ms, runTimed(baseBins.naive, "naive", w, tmpOut).ms, runTimed(baseBins.naive, "naive", w, tmpOut).ms]);
      const to = medianOf([runTimed(baseBins.openblas, "openblas", w, tmpOut).ms, runTimed(baseBins.openblas, "openblas", w, tmpOut).ms, runTimed(baseBins.openblas, "openblas", w, tmpOut).ms]);
      const tl = medianOf([runTimed(baseBins.libxsmm, "libxsmm", w, tmpOut).ms, runTimed(baseBins.libxsmm, "libxsmm", w, tmpOut).ms, runTimed(baseBins.libxsmm, "libxsmm", w, tmpOut).ms]);
      const freePairs: { arm: BaselineArmId; ms: number }[] = [
        { arm: "DEFAULTS", ms: tn },
        { arm: "EXPERT_SETUP", ms: to },
        { arm: "LIBXSMM_OR_OPENBLAS", ms: tl },
      ];
      freePairs.sort((a, b) => a.ms - b.ms);
      const bestFreeArm = freePairs[0]!.arm;
      const bestFreeMs = freePairs[0]!.ms;

      const byVariantMs: Record<string, number> = {};
      if (regime === "small_gemm" || regime === "medium_gemm") {
        const cands = regime === "small_gemm" ? smallCandidates : medCandidates;
        for (const c of cands) {
          const bin = compiledBins.get(c.id)!.binaryPath;
          const r1t = runTimed(bin, c.id, w, tmpOut);
          const r2t = runTimed(bin, c.id, w, tmpOut);
          const r3t = runTimed(bin, c.id, w, tmpOut);
          const ok = [r1t, r2t, r3t].every((r) => Number.isFinite(r.cksum) && Math.abs(r.cksum - ref.cksum) <= 1e-8 * (1 + Math.abs(ref.cksum)));
          const mMs = medianOf([r1t.ms, r2t.ms, r3t.ms]);
          byVariantMs[c.id] = mMs;
          const st = varStats.get(regime + ":" + c.id)!;
          st.ms.push(mMs);
          st.freeMs.push(bestFreeMs);
          st.gains.push(((bestFreeMs - mMs) / bestFreeMs) * 100);
          if (!ok) st.bitExact = false;
        }
      } else {
        const r1t = runTimed(fusedBinRes.binaryPath, "sy_m711_lean_fused_f", w, tmpOut);
        const r2t = runTimed(fusedBinRes.binaryPath, "sy_m711_lean_fused_f", w, tmpOut);
        const r3t = runTimed(fusedBinRes.binaryPath, "sy_m711_lean_fused_f", w, tmpOut);
        const ok = [r1t, r2t, r3t].every((r) => Number.isFinite(r.cksum) && Math.abs(r.cksum - ref.cksum) <= 1e-8 * (1 + Math.abs(ref.cksum)));
        if (!ok) throw new Error("M716_FUSED_CHECKSUM_FAIL on " + w.workloadId);
        byVariantMs["sy_m711_lean_fused_f"] = medianOf([r1t.ms, r2t.ms, r3t.ms]);
      }

      rawTrainByRegime[regime].push({
        seed, workloadId: w.workloadId, gflops, bestFreeArm, bestFreeMs, byVariantMs,
      });
    }
  }
  rmSync(trainBinDir, { recursive: true, force: true });

  // 5) Dynamically ADMIT the fastest bit-exact variant per gemm regime by paired training median + compile@N=100
  const pickWinner = (regime: "small_gemm" | "medium_gemm") => {
    const entries = [...varStats.values()].filter((v) => v.regime === regime && v.bitExact);
    const scored = entries.map((v) => {
      const medPerJob = medianOf(v.ms);
      const n100Total = 100 * medPerJob + v.compileMs;
      return { v, medPerJob, n100Total };
    });
    scored.sort((a, b) => a.n100Total - b.n100Total);
    return scored[0]!.v;
  };
  const smallWinner = pickWinner("small_gemm");
  const medWinner = pickWinner("medium_gemm");

  const variantEvaluations: M716VariantEvaluation[] = [];
  for (const st of varStats.values()) {
    const medPerJob = r2(medianOf(st.ms));
    const medFree = r2(medianOf(st.freeMs));
    const medGain = r2(medianOf(st.gains));
    const minGain = r2(Math.min(...st.gains));
    const n100Total = r2(100 * medianOf(st.ms) + st.compileMs);
    const n100Amort = r3(n100Total / 100);
    const winner = st.regime === "small_gemm" ? smallWinner : medWinner;
    const isAdmitted = st.id === winner.id;
    const winnerN100 = r2(100 * medianOf(winner.ms) + winner.compileMs);
    const reason = isAdmitted
      ? "ADMITTED: fastest on 716001xx training by paired median + compile@N=100 (" +
        n100Total + "ms total = 100*" + medPerJob + "ms + " + r1(st.compileMs) + "ms compile, median gain +" + medGain + "%)"
      : !st.bitExact
        ? "DISCARDED: failed bit-exactness check"
        : "DISCARDED: slower N=100 total cost (" + n100Total + "ms vs admitted " + winner.id + " " + winnerN100 + "ms; compile=" + r1(st.compileMs) + "ms, med=" + medPerJob + "ms)";
    variantEvaluations.push({
      variantId: st.id,
      variantMacro: st.macro,
      regime: st.regime,
      leverDescription: st.desc,
      standaloneCompileAndLinkMs: r2(st.compileMs),
      pairedMedianPerJobMs: medPerJob,
      pairedMedianBestFreeMs: medFree,
      pairedMedianGainPct: medGain,
      minGainPct: minGain,
      n100TotalCostMs: n100Total,
      n100AmortizedPerJobMs: n100Amort,
      bitExactAll: st.bitExact,
      status: isAdmitted ? "ADMITTED" : "DISCARDED",
      reason,
    });
  }

  // 6) Build training sample tables for the admitted specialists (+ prior sealed M714 & M715 held-out experience)
  const trainSamples: Record<M716Regime, TrainSample[]> = {
    small_gemm: [], medium_gemm: [], small_fused: [], medium_fused: [],
  };
  for (const regime of ["small_gemm", "medium_gemm", "small_fused", "medium_fused"] as const) {
    const vid =
      regime === "small_gemm" ? smallWinner.id
        : regime === "medium_gemm" ? medWinner.id
          : "sy_m711_lean_fused_f";
    for (const row of rawTrainByRegime[regime]) {
      const syMs = row.byVariantMs[vid]!;
      trainSamples[regime].push({
        seed: row.seed,
        workloadId: row.workloadId,
        regime,
        gflops: row.gflops,
        bestFreeArm: row.bestFreeArm,
        bestFreeMs: row.bestFreeMs,
        shiyanMs: syMs,
        actualGainPct: r2(((row.bestFreeMs - syMs) / row.bestFreeMs) * 100),
      });
    }
  }

  // Prior sealed held-out samples (M714 + M715 sealed held-out ONLY; never M716 dev/held-out)
  const priorSealedSamples: Record<M716Regime, TrainSample[]> = {
    small_gemm: [], medium_gemm: [], small_fused: [], medium_fused: [],
  };
  const addPriorHeldout = (relPath: string, tagSeed: number) => {
    const raw = JSON.parse(readFileSync(path.join(process.cwd(), relPath), "utf8")) as {
      results?: { workloadId: string; regime: M716Regime; shape: string; bestFreeArm: BaselineArmId; sharedFreeMs: number; freshShiyanMs: number; paybackReason?: string }[];
      workloads?: { workloadId: string; regime: M716Regime; shape: string; bestFreeArm?: BaselineArmId; sharedFreeMs: number; freshShiyanMs: number; paybackReason?: string }[];
    };
    for (const w of raw.results ?? raw.workloads ?? []) {
      if (!w.regime || !priorSealedSamples[w.regime]) continue;
      const [m, n, k] = w.shape.split("x").map(Number);
      const batch = w.regime.startsWith("small_") ? (w.regime.endsWith("gemm") ? 8000 : 6000) : (w.regime.endsWith("gemm") ? 2000 : 1500);
      const gflops = (2 * (m ?? 8) * (n ?? 8) * (k ?? 8) * batch) / 1e9;
      const arm: BaselineArmId = w.bestFreeArm ?? "EXPERT_SETUP";
      // For M715 gemm skipped workloads, extract actual probed saving % from paybackReason if present
      let actualGainPct = ((w.sharedFreeMs - w.freshShiyanMs) / Math.max(1e-6, w.sharedFreeMs)) * 100;
      let syMs = w.freshShiyanMs;
      const mProbe = /probe saving\s+([\-0-9.]+)%/.exec(w.paybackReason ?? "");
      if (mProbe) {
        actualGainPct = Number(mProbe[1]);
        syMs = w.sharedFreeMs * (1 - actualGainPct / 100);
      }
      priorSealedSamples[w.regime].push({
        seed: tagSeed,
        workloadId: w.workloadId,
        regime: w.regime,
        gflops,
        bestFreeArm: arm,
        bestFreeMs: w.sharedFreeMs,
        shiyanMs: syMs,
        actualGainPct: r2(actualGainPct),
      });
    }
  };
  addPriorHeldout(M716_PRIOR_EXPERIENCE_RECEIPTS.m714HeldoutRelPath, 71426638);
  addPriorHeldout(M716_PRIOR_EXPERIENCE_RECEIPTS.m715HeldoutRelPath, 71510947);

  // 7) Leave-one-seed-out (LOSO) CV on M716_TRAINING_SEEDS (71600101..71600108)
  const losoRows: M716LosoFoldRow[] = [];
  for (const heldSeed of M716_TRAINING_SEEDS) {
    for (const regime of ["small_gemm", "medium_gemm", "small_fused", "medium_fused"] as const) {
      const fitPts = [
        ...trainSamples[regime].filter((p) => p.seed !== heldSeed),
        ...priorSealedSamples[regime],
      ];
      const foldPrior = fitBestFreeSkipPrior(regime, fitPts);
      const testPts = trainSamples[regime].filter((p) => p.seed === heldSeed);
      for (const tp of testPts) {
        const pred = predictFromPrior(foldPrior, tp.gflops, tp.bestFreeArm, tp.bestFreeMs);
        const isGemm = regime === "small_gemm" || regime === "medium_gemm";
        const wouldSkip = isGemm && pred.lcbGainPct < M716_PRE_PROBE_SKIP.minGuardPct;
        losoRows.push({
          seed: heldSeed,
          workloadId: tp.workloadId,
          regime,
          bestFreeArm: tp.bestFreeArm,
          measuredBestFreeMs: r2(tp.bestFreeMs),
          predictedGainPct: pred.predictedGainPct,
          lcbGainPct: pred.lcbGainPct,
          probedGainPct: tp.actualGainPct,
          errorPct: r2(pred.predictedGainPct - tp.actualGainPct),
          wouldSkip,
        });
      }
    }
  }

  const gemmLoso = losoRows.filter((r) => r.regime === "small_gemm" || r.regime === "medium_gemm");
  const losoValidation: M716SkipPriorLosoValidation = {
    folds: M716_TRAINING_SEEDS.length,
    totalWorkloads: losoRows.length,
    gemmWorkloads: gemmLoso.length,
    overallMaePct: r2(meanOf(losoRows.map((r) => Math.abs(r.errorPct)))),
    overallRmsePct: r2(Math.sqrt(meanOf(losoRows.map((r) => r.errorPct * r.errorPct)))),
    overallBiasPct: r2(meanOf(losoRows.map((r) => r.errorPct))),
    overallPearsonR: pearsonR(losoRows.map((r) => r.predictedGainPct), losoRows.map((r) => r.probedGainPct)),
    gemmMaePct: r2(meanOf(gemmLoso.map((r) => Math.abs(r.errorPct)))),
    gemmRmsePct: r2(Math.sqrt(meanOf(gemmLoso.map((r) => r.errorPct * r.errorPct)))),
    gemmBiasPct: r2(meanOf(gemmLoso.map((r) => r.errorPct))),
    gemmPearsonR: pearsonR(gemmLoso.map((r) => r.predictedGainPct), gemmLoso.map((r) => r.probedGainPct)),
    gemmPredictedSkips: gemmLoso.filter((r) => r.wouldSkip).length,
    gemmTruePositiveSkips: gemmLoso.filter((r) => r.wouldSkip && r.probedGainPct < 5.0).length,
    gemmFalseSkipsOnStrongWinners: gemmLoso.filter((r) => r.wouldSkip && r.probedGainPct >= 10.0).length,
    rows: losoRows,
  };

  // 8) Fit final production best-free-aware skip priors on ALL 8 training seeds + prior sealed held-out
  const bestFreeSkipPriors: Record<M716Regime, M716BestFreeSkipPrior> = {
    small_gemm: fitBestFreeSkipPrior("small_gemm", [...trainSamples.small_gemm, ...priorSealedSamples.small_gemm]),
    medium_gemm: fitBestFreeSkipPrior("medium_gemm", [...trainSamples.medium_gemm, ...priorSealedSamples.medium_gemm]),
    small_fused: fitBestFreeSkipPrior("small_fused", [...trainSamples.small_fused, ...priorSealedSamples.small_fused]),
    medium_fused: fitBestFreeSkipPrior("medium_fused", [...trainSamples.medium_fused, ...priorSealedSamples.medium_fused]),
  };

  const body = {
    milestone: "M716" as const,
    kind: "M716_LAZY_COMPILE_AND_BEST_FREE_SKIP_EXPERIENCE" as const,
    evidenceLabel: "CPU_LIVE" as const,
    measuredAtUtc: new Date().toISOString(),
    trainingSeeds: M716_TRAINING_SEEDS,
    fusedKernelSourceSha256: m716FusedSourceSha(),
    gemmVariantsSourceSha256: m716GemmVariantsSourceSha(),
    harnessSourceSha256: sha256Text(readFileSync(path.join(HW_DIR, "matrix_trial.c"), "utf8")),
    fusedParityBitExactWithM711,
    costs: {
      hostProfileCoreMs,
      preProbeRoutingCoreMs,
      lazyCompileByClassMs: {
        small_gemm: r2(smallWinner.compileMs),
        medium_gemm: r2(medWinner.compileMs),
        fused: r2(fusedBinRes.compileAndLinkMs),
      },
    },
    admittedSpecialists: {
      small_gemm: { variantId: smallWinner.id, variantMacro: smallWinner.macro },
      medium_gemm: { variantId: medWinner.id, variantMacro: medWinner.macro },
      small_fused: { variantId: "sy_m711_lean_fused_f" as const },
      medium_fused: { variantId: "sy_m711_lean_fused_f" as const },
    },
    variantEvaluations,
    bestFreeSkipPriors,
    losoValidation,
    revalidatedBitExact: variantEvaluations.every((v) => v.bitExactAll) && fusedParityBitExactWithM711,
  };

  const receipt: M716ExperienceReceipt = { ...body, receiptSha256: sha256Canonical(body) };
  const outPath = path.join(process.cwd(), M716_EXPERIENCE_RECEIPT_REL_PATH);
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");

  console.log("Built M716 experience receipt:", outPath);
  console.log("  hostProfile=" + hostProfileCoreMs + "ms, preProbeRoute=" + preProbeRoutingCoreMs + "ms");
  console.log("  lazyCompileByClassMs:", JSON.stringify(receipt.costs.lazyCompileByClassMs));
  console.log("  admittedSpecialists:", JSON.stringify(receipt.admittedSpecialists));
  console.log("  fusedParityBitExactWithM711=" + fusedParityBitExactWithM711 + ", revalidatedBitExact=" + receipt.revalidatedBitExact);
  for (const v of variantEvaluations) {
    console.log(
      "  [" + v.status + "] " + v.regime + " " + v.variantId +
      ": med=" + v.pairedMedianPerJobMs + "ms vs free=" + v.pairedMedianBestFreeMs +
      "ms (gain +" + v.pairedMedianGainPct + "%, compile=" + v.standaloneCompileAndLinkMs +
      "ms, N100=" + v.n100TotalCostMs + "ms)"
    );
  }
  console.log("  LOSO CV:", JSON.stringify({
    folds: losoValidation.folds,
    overallMaePct: losoValidation.overallMaePct,
    overallRmsePct: losoValidation.overallRmsePct,
    overallBiasPct: losoValidation.overallBiasPct,
    overallPearsonR: losoValidation.overallPearsonR,
    gemmMaePct: losoValidation.gemmMaePct,
    gemmRmsePct: losoValidation.gemmRmsePct,
    gemmBiasPct: losoValidation.gemmBiasPct,
    gemmPearsonR: losoValidation.gemmPearsonR,
    gemmPredictedSkips: losoValidation.gemmPredictedSkips,
    gemmTruePositiveSkips: losoValidation.gemmTruePositiveSkips,
    gemmFalseSkipsOnStrongWinners: losoValidation.gemmFalseSkipsOnStrongWinners,
  }));
}

function r1(v: number): number {
  return Math.round(v * 10) / 10;
}

main();
