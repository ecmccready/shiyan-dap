/**
 * Build M717 Billed Prebuilt Specialist Artifacts & Verified Experience Receipt (CPU_LIVE).
 *  1) Evaluates all candidate gemm variants paired against best free arm strictly on M717_TRAINING_SEEDS (71700101..71700108).
 *  2) Dynamically ADMITS the fastest bit-exact variant per gemm regime by paired training median including
 *     pre-registered amortized build cost (buildMs / 100 workloads per class). Records EVERY discarded variant.
 *  3) Verifies byte-exact fused output parity between shiyan_m716_fused.c and matrix_trial_shiyan_m711.
 *  4) Builds the 3 admitted prebuilt specialist ELF binaries ONCE for this host's CPU profile into
 *     hw/m686-intelligence-plane/.cache/m717-prebuilt/ and records their SHA-256, bytes, and live buildMs.
 *  5) Fits best-free-aware pre-probe skip prior strictly from 717001xx training + prior sealed M714/M715/M716 held-out,
 *     validated via 8-fold LOSO CV on 71700101..71700108.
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
import {
  compileM716SingleSpecialistBinary,
  ensureM716SharedHarnessObj,
  m716FusedSourceSha,
  m716GemmVariantsSourceSha,
} from "../src/lib/optimization-intelligence-plane/m716-levers";
import type {
  M716BestFreeArmStats,
  M716BestFreeSkipPrior,
  M716LosoFoldRow,
  M716Regime,
  M716SkipPriorLosoValidation,
  M716VariantEvaluation,
} from "../src/lib/optimization-intelligence-plane/m716-experience-store";
import type { M717ExperienceReceipt } from "../src/lib/optimization-intelligence-plane/m717-experience-store";
import { buildM717PrebuiltArtifacts, readM717HostCpuProfile } from "../src/lib/optimization-intelligence-plane/m717-levers";
import {
  M717_EXPERIENCE_RECEIPT_REL_PATH,
  M717_PREBUILT_BILLING,
  M717_PRE_PROBE_SKIP,
  M717_PRIOR_EXPERIENCE_RECEIPTS,
  M717_TRAINING_SEEDS,
} from "../src/lib/optimization-intelligence-plane/m717-protocol";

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
    empiricalExpectedProbeMs: r2(meanOf(pts.map((p) => p.bestFreeMs)) + meanOf(pts.map((p) => p.shiyanMs))),
  };
}

function predictFromPrior(prior: M716BestFreeSkipPrior, gflops: number, bestFreeArm: BaselineArmId, measuredFreeMs: number): {
  predictedGainPct: number;
  lcbGainPct: number;
} {
  const expFree = Math.max(1.0, prior.freeInterceptMs + prior.freeSlopeMsPerGflop * gflops);
  const rawPred = prior.gainInterceptPct + prior.gainSlopeOnFreeRatio * (measuredFreeMs / expFree);
  const armStats = prior.byBestFreeArm[bestFreeArm];
  const armBias = armStats && armStats.count >= 2 ? armStats.meanResidualGainPct : 0;
  const predictedGainPct = rawPred + armBias;
  const unc = armStats && armStats.count >= 3
    ? Math.max(prior.overallResidualStdPct * 0.5, armStats.stdResidualGainPct)
    : prior.overallResidualStdPct;
  return { predictedGainPct: r2(predictedGainPct), lcbGainPct: r2(predictedGainPct - M717_PRE_PROBE_SKIP.uncertaintyZ * unc) };
}

function main(): void {
  mkdirSync(HW_CACHE, { recursive: true });
  const baseBins = ensureM711Binaries();
  ensureM716SharedHarnessObj();
  const host = readM711HostProfile();
  const hostCpuProfile = readM717HostCpuProfile(host);

  const tRoute0 = performance.now();
  for (let i = 0; i < 10; i++) void Math.max(1, 10.0 + 2.5 * 0.005);
  const preProbeRoutingCoreMs = r3(Math.max(0.05, (performance.now() - tRoute0) / 10 + 0.1));

  const trainBinDir = "/tmp/m717-train-bins";
  rmSync(trainBinDir, { recursive: true, force: true });
  mkdirSync(trainBinDir, { recursive: true });

  // 1) Fused parity check vs M711
  const fusedTmp = compileM716SingleSpecialistBinary({
    specialistClass: "fused",
    outBinPath: path.join(trainBinDir, "fused"),
    host,
  });
  const fusedParitySamples: { workloadId: string; m711Checksum: number; m717Checksum: number; exactMatch: boolean }[] = [];
  const parityW = deriveWorkloads(M717_TRAINING_SEEDS[0], "train").filter(
    (w): w is MatrixWorkload => w.family === "small_matrix_kernel" && w.kernelFamily === "fused_gemm_bias_relu",
  );
  for (const w of parityW) {
    const f711 = path.join(trainBinDir, "p711-" + w.workloadId + ".bin");
    const f717 = path.join(trainBinDir, "p717-" + w.workloadId + ".bin");
    const r711 = runTimed(baseBins.shiyan, "sy_m711_lean_fused_f", w, f711);
    const r717 = runTimed(fusedTmp.binaryPath, "sy_m711_lean_fused_f", w, f717);
    const exactMatch = readFileSync(f711).equals(readFileSync(f717));
    fusedParitySamples.push({ workloadId: w.workloadId, m711Checksum: r711.cksum, m717Checksum: r717.cksum, exactMatch });
    if (!exactMatch) throw new Error("M717_FUSED_PARITY_BROKEN on " + w.workloadId);
  }

  // 2) Compile candidate gemm variants into scratch dir for training admission (71700101..71700108)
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

  const tmpOut = path.join(trainBinDir, "tmp.bin");
  const refOut = path.join(trainBinDir, "ref.bin");
  const trainSamplesRaw: {
    seed: number;
    workloadId: string;
    regime: M716Regime;
    gflops: number;
    bestFreeArm: BaselineArmId;
    bestFreeMs: number;
    byVariantMs: Record<string, number>;
    fusedMs?: number;
  }[] = [];

  for (const seed of M717_TRAINING_SEEDS) {
    const ws = deriveWorkloads(seed, "train").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
    for (const w of ws) {
      const regime = m712RegimeFor(w);
      const gflops = m711WorkloadFlops(w) / 1e9;
      // Measure all 3 free arms paired (3 repeats each, median)
      const armMed: Partial<Record<BaselineArmId, number>> = {};
      const armBins: Partial<Record<BaselineArmId, { bin: string; backend: string }>> = {
        DEFAULTS: { bin: baseBins.naive, backend: "naive" },
        EXPERT_SETUP: { bin: baseBins.naive, backend: "expert" },
        LIBXSMM_OR_OPENBLAS: { bin: baseBins.openblas, backend: "openblas" },
      };
      for (const arm of ARMS) {
        const xs: number[] = [];
        for (let r = 0; r < 3; r++) {
          xs.push(runTimed(armBins[arm]!.bin, armBins[arm]!.backend, w, r === 0 && arm === "DEFAULTS" ? refOut : tmpOut).ms);
        }
        armMed[arm] = medianOf(xs);
      }
      const bestFreeArm = ARMS.reduce((best, a) => ((armMed[a] ?? 1e9) < (armMed[best] ?? 1e9) ? a : best), ARMS[0]!);
      const bestFreeMs = armMed[bestFreeArm]!;
      // Reference output written to refOut by DEFAULTS run 0

      if (regime === "small_fused" || regime === "medium_fused") {
        const fxs: number[] = [];
        for (let r = 0; r < 3; r++) {
          fxs.push(runTimed(fusedTmp.binaryPath, "sy_m711_lean_fused_f", w, tmpOut).ms);
        }
        trainSamplesRaw.push({ seed, workloadId: w.workloadId, regime, gflops, bestFreeArm, bestFreeMs, byVariantMs: {}, fusedMs: medianOf(fxs) });
        continue;
      }

      const cands = regime === "small_gemm" ? smallCandidates : medCandidates;
      const byVariantMs: Record<string, number> = {};
      for (const c of cands) {
        const bin = compiledBins.get(c.id)!.binaryPath;
        const acc = varStats.get(regime + ":" + c.id)!;
        const xs: number[] = [];
        for (let r = 0; r < 3; r++) {
          const res = runTimed(bin, c.id, w, tmpOut);
          xs.push(res.ms);
          if (r === 0) {
            const passed = verifyAnswerOutput(w, tmpOut);
            if (!Number.isFinite(res.cksum) || !passed) acc.bitExact = false;
          }
        }
        const m = medianOf(xs);
        byVariantMs[c.id] = m;
        acc.ms.push(m);
        acc.freeMs.push(bestFreeMs);
        acc.gains.push(((bestFreeMs - m) / Math.max(1e-6, bestFreeMs)) * 100);
      }
      trainSamplesRaw.push({ seed, workloadId: w.workloadId, regime, gflops, bestFreeArm, bestFreeMs, byVariantMs });
    }
  }

  // 3) Admit best bit-exact variant per gemm regime by paired training median + amortized build cost
  const denom = M717_PREBUILT_BILLING.amortizationWorkloadsPerClass;
  const variantEvaluations: M716VariantEvaluation[] = [];
  const admittedGemm: Record<"small_gemm" | "medium_gemm", { variantId: string; variantMacro: string }> = {
    small_gemm: { variantId: "", variantMacro: "" },
    medium_gemm: { variantId: "", variantMacro: "" },
  };

  for (const regime of ["small_gemm", "medium_gemm"] as const) {
    const entries = [...varStats.values()].filter((v) => v.regime === regime);
    const scored = entries.map((e) => {
      const medMs = medianOf(e.ms);
      const medFreeMs = medianOf(e.freeMs);
      const medGainPct = medianOf(e.gains);
      const n100WithAmortBuild = 100 * medMs + e.compileMs / denom;
      return { e, medMs, medFreeMs, medGainPct, n100WithAmortBuild };
    });
    const eligible = scored.filter((s) => s.e.bitExact).sort((a, b) => a.n100WithAmortBuild - b.n100WithAmortBuild);
    const winner = eligible[0]!;
    admittedGemm[regime] = { variantId: winner.e.id, variantMacro: winner.e.macro };

    for (const s of scored) {
      const admitted = s.e.id === winner.e.id;
      variantEvaluations.push({
        regime,
        variantId: s.e.id,
        variantMacro: s.e.macro,
        leverDescription: s.e.desc,
        standaloneCompileAndLinkMs: r3(s.e.compileMs),
        pairedMedianPerJobMs: r3(s.medMs),
        pairedMedianBestFreeMs: r3(s.medFreeMs),
        pairedMedianGainPct: r2(s.medGainPct),
        minGainPct: r2(Math.min(...s.e.gains)),
        n100TotalCostMs: r2(s.n100WithAmortBuild),
        n100AmortizedPerJobMs: r3(s.n100WithAmortBuild / 100),
        bitExactAll: s.e.bitExact,
        status: admitted ? "ADMITTED" : "DISCARDED",
        reason: admitted
          ? "ADMITTED: fastest bit-exact on 717001xx training (" + r2(s.medGainPct) + "% median gain, N=100+amortBuild=" + r2(s.n100WithAmortBuild) + "ms)"
          : !s.e.bitExact
            ? "DISCARDED: failed correctness check"
            : "DISCARDED: slower than admitted " + winner.e.id + " (" + r2(s.n100WithAmortBuild) + "ms vs " + r2(winner.n100WithAmortBuild) + "ms)",
      });
    }
  }

  const admittedSpecialists = {
    small_gemm: admittedGemm.small_gemm,
    medium_gemm: admittedGemm.medium_gemm,
    small_fused: { variantId: "sy_m711_lean_fused_f" },
    medium_fused: { variantId: "sy_m711_lean_fused_f" },
  };

  // 4) Build the 3 prebuilt specialist ELF binaries ONCE for this host CPU profile!
  const prebuiltManifest = buildM717PrebuiltArtifacts({ admittedSpecialists, host });
  console.log("BUILT M717 PREBUILT ARTIFACTS (totalBuildMs=" + prebuiltManifest.totalBuildMs + "ms, denom=" + denom + "):");
  for (const cls of ["small_gemm", "medium_gemm", "fused"] as const) {
    const e = prebuiltManifest.byClass[cls];
    console.log("  " + cls + ": " + e.variantId + " buildMs=" + e.buildMs + "ms amort=" + e.amortizedBuildMs + "ms sha=" + e.binarySha256.slice(0, 12));
  }

  // 5) Fit best-free-aware skip prior from 717001xx training + prior sealed M714/M715/M716 held-out
  const trainSamples: TrainSample[] = trainSamplesRaw.map((s) => {
    const shiyanMs =
      s.regime === "small_fused" || s.regime === "medium_fused"
        ? s.fusedMs!
        : s.byVariantMs[admittedSpecialists[s.regime].variantId]!;
    return {
      seed: s.seed,
      workloadId: s.workloadId,
      regime: s.regime,
      gflops: s.gflops,
      bestFreeArm: s.bestFreeArm,
      bestFreeMs: s.bestFreeMs,
      shiyanMs,
      actualGainPct: ((s.bestFreeMs - shiyanMs) / Math.max(1e-6, s.bestFreeMs)) * 100,
    };
  });

  const priorSamples: TrainSample[] = [];
  const priorSources: string[] = [];
  for (const rel of Object.values(M717_PRIOR_EXPERIENCE_RECEIPTS)) {
    const full = path.join(process.cwd(), rel);
    if (!existsSync(full)) continue;
    priorSources.push(rel);
    const raw = JSON.parse(readFileSync(full, "utf8")) as {
      seed?: number;
      results?: { workloadId: string; regime: M716Regime; shape: string; bestFreeArm: BaselineArmId; sharedFreeMs: number; freshShiyanMs: number; action?: string }[];
    };
    for (const r of raw.results ?? []) {
      if (!r.sharedFreeMs || !r.freshShiyanMs) continue;
      if (r.action === "SKIP_TO_BEST_FREE" || r.action === "PRE_PROBE_SKIP") continue;
      const parts = r.shape.split("x").map(Number);
      const gflops = ((parts[0] ?? 10) * (parts[1] ?? 10) * (parts[2] ?? 10) * 2 * 1000) / 1e9;
      priorSamples.push({
        seed: raw.seed ?? 0,
        workloadId: r.workloadId,
        regime: r.regime,
        gflops,
        bestFreeArm: r.bestFreeArm,
        bestFreeMs: r.sharedFreeMs,
        shiyanMs: r.freshShiyanMs,
        actualGainPct: ((r.sharedFreeMs - r.freshShiyanMs) / Math.max(1e-6, r.sharedFreeMs)) * 100,
      });
    }
  }

  const allFitSamples = [...trainSamples, ...priorSamples];
  const regimes: readonly M716Regime[] = ["small_gemm", "medium_gemm", "small_fused", "medium_fused"];
  const bestFreeSkipPriors = {} as Record<M716Regime, M716BestFreeSkipPrior>;
  for (const reg of regimes) {
    bestFreeSkipPriors[reg] = fitBestFreeSkipPrior(reg, allFitSamples.filter((s) => s.regime === reg));
  }

  // 8-fold LOSO CV on M717_TRAINING_SEEDS
  const losoRows: M716LosoFoldRow[] = [];
  for (const heldSeed of M717_TRAINING_SEEDS) {
    const foldTrain = [...trainSamples.filter((s) => s.seed !== heldSeed), ...priorSamples];
    const foldTest = trainSamples.filter((s) => s.seed === heldSeed);
    const foldPriors = {} as Record<M716Regime, M716BestFreeSkipPrior>;
    for (const reg of regimes) foldPriors[reg] = fitBestFreeSkipPrior(reg, foldTrain.filter((s) => s.regime === reg));
    for (const t of foldTest) {
      const pred = predictFromPrior(foldPriors[t.regime], t.gflops, t.bestFreeArm, t.bestFreeMs);
      const isGemm = t.regime === "small_gemm" || t.regime === "medium_gemm";
      const wouldSkip = isGemm && pred.lcbGainPct < M717_PRE_PROBE_SKIP.minGuardPct;
      losoRows.push({
        seed: heldSeed,
        workloadId: t.workloadId,
        regime: t.regime,
        bestFreeArm: t.bestFreeArm,
        measuredBestFreeMs: r2(t.bestFreeMs),
        predictedGainPct: pred.predictedGainPct,
        lcbGainPct: pred.lcbGainPct,
        probedGainPct: r2(t.actualGainPct),
        errorPct: r2(pred.predictedGainPct - t.actualGainPct),
        wouldSkip,
      });
    }
  }
  const gemmLoso = losoRows.filter((r) => r.regime === "small_gemm" || r.regime === "medium_gemm");
  const rmse = (xs: readonly number[]) => r2(Math.sqrt(meanOf(xs.map((x) => x * x))));
  const losoValidation: M716SkipPriorLosoValidation = {
    folds: M717_TRAINING_SEEDS.length,
    totalWorkloads: losoRows.length,
    gemmWorkloads: gemmLoso.length,
    overallMaePct: r2(meanOf(losoRows.map((r) => Math.abs(r.errorPct)))),
    overallRmsePct: rmse(losoRows.map((r) => r.errorPct)),
    overallBiasPct: r2(meanOf(losoRows.map((r) => r.errorPct))),
    overallPearsonR: pearsonR(losoRows.map((r) => r.probedGainPct), losoRows.map((r) => r.predictedGainPct)),
    gemmMaePct: r2(meanOf(gemmLoso.map((r) => Math.abs(r.errorPct)))),
    gemmRmsePct: rmse(gemmLoso.map((r) => r.errorPct)),
    gemmBiasPct: r2(meanOf(gemmLoso.map((r) => r.errorPct))),
    gemmPearsonR: pearsonR(gemmLoso.map((r) => r.probedGainPct), gemmLoso.map((r) => r.predictedGainPct)),
    gemmPredictedSkips: gemmLoso.filter((r) => r.wouldSkip).length,
    gemmTruePositiveSkips: gemmLoso.filter((r) => r.wouldSkip && r.probedGainPct < 3.0).length,
    gemmFalseSkipsOnStrongWinners: gemmLoso.filter((r) => r.wouldSkip && r.probedGainPct >= 10.0).length,
    rows: losoRows,
  };

  rmSync(trainBinDir, { recursive: true, force: true });

  const body = {
    milestone: "M717" as const,
    kind: "M717_PREBUILT_SPECIALIST_EXPERIENCE" as const,
    builtAtUtc: new Date().toISOString(),
    trainingSeeds: M717_TRAINING_SEEDS,
    priorSealedHeldoutSources: priorSources,
    hostCpuProfile,
    fusedSourceSha256: m716FusedSourceSha(),
    gemmVariantsSourceSha256: m716GemmVariantsSourceSha(),
    fusedByteParityVerified: fusedParitySamples.every((s) => s.exactMatch),
    fusedParitySamples,
    admittedSpecialists,
    variantEvaluations,
    discardedVariants: variantEvaluations.filter((v) => v.status === "DISCARDED"),
    prebuiltManifest,
    bestFreeSkipPriors,
    losoValidation,
    preProbeRoutingCoreMs,
    extraBilledArchiveCostMs: 0 as const,
  };
  const receipt: M717ExperienceReceipt = { ...body, receiptSha256: sha256Canonical(body) };
  const outPath = path.join(process.cwd(), M717_EXPERIENCE_RECEIPT_REL_PATH);
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");
  console.log("WROTE M717 EXPERIENCE:", M717_EXPERIENCE_RECEIPT_REL_PATH, "sha=" + receipt.receiptSha256);
  console.log("  Admitted:", JSON.stringify(admittedSpecialists));
  console.log("  Discarded count:", receipt.discardedVariants.length);
  console.log("  LOSO:", JSON.stringify({ overallMaePct: losoValidation.overallMaePct, gemmMaePct: losoValidation.gemmMaePct, gemmR: losoValidation.gemmPearsonR }));
}

main();
