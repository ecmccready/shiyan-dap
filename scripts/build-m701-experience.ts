/**
 * M701 pre-freeze training experience builder (CPU_LIVE, matrix subset only).
 * Cuts REAL experience work legitimately (same accounting rules, 100% measured and billed):
 *  1. Compact 3-function AVX-512 kernel compile (build-m701.sh --shiyan-only).
 *  2. Targeted 2-workload training set from M701_TRAINING_SEEDS[0] (70100101):
 *     one small workload (batched_gemm:small) and one medium workload (fused_gemm_bias_relu:medium),
 *     reusing identical tile geometry across batched_gemm <-> fused_gemm_bias_relu.
 * Fits FLOP-linear cost models for BOTH Shiyan and reference OpenBLAS strictly from training entries.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical, sha256Text } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { expertCandidate, HW_DIR, hostFingerprint } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { deriveWorkloads } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { matrixProxyM701, measureM701, type M701FlopCostModel, type M701TrainingEntry } from "../src/lib/optimization-intelligence-plane/m701-engine";
import { ensureM701Binaries, m701KernelSourceSha, m701MatrixLeverSpace, m701SizeBucket, m701WorkloadFlops, readM701HostProfile } from "../src/lib/optimization-intelligence-plane/m701-levers";
import { M701_TRAINING_RECEIPT_REL_PATH, M701_TRAINING_SEEDS } from "../src/lib/optimization-intelligence-plane/m701-protocol";

function fitFlopModel(entries: readonly M701TrainingEntry[]): M701FlopCostModel {
  const valid = entries.filter((e) => e.answerPassed && Number.isFinite(e.coreMs));
  if (valid.length < 2) {
    return { interceptCoreMs: valid[0]?.coreMs ?? 10, slopeCoreMsPerGflop: 0 };
  }
  const xs = valid.map((e) => e.flops / 1e9);
  const ys = valid.map((e) => e.coreMs);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0;
  let den = 0;
  for (let i = 0; i < xs.length; i++) {
    num += (xs[i]! - mx) * (ys[i]! - my);
    den += (xs[i]! - mx) * (xs[i]! - mx);
  }
  const slope = den > 1e-12 ? Math.max(0, num / den) : 0;
  const intercept = Math.max(1.0, my - slope * mx);
  return {
    interceptCoreMs: Number(intercept.toFixed(4)),
    slopeCoreMsPerGflop: Number(slope.toFixed(4)),
  };
}

async function main(): Promise<void> {
  const startedAtUtc = new Date().toISOString();
  const host = readM701HostProfile();
  const fp = hostFingerprint();

  ensureM701Binaries();
  const tCompile0 = performance.now();
  execFileSync("bash", [path.join(HW_DIR, "build-m701.sh"), "--shiyan-only"], { stdio: "pipe" });
  const kernelCompileCoreMs = Number((performance.now() - tCompile0).toFixed(3));

  const trainingSeed = M701_TRAINING_SEEDS[0]!;
  const allTrain = deriveWorkloads(trainingSeed, "train").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
  // Targeted 2-workload representative set: 1 small (batched_gemm) + 1 medium (fused_gemm_bias_relu).
  const smallTrain = allTrain.find((w) => w.kernelFamily === "batched_gemm" && m701SizeBucket(w) === "small") ?? allTrain[0]!;
  const mediumTrain = allTrain.find((w) => w.kernelFamily === "fused_gemm_bias_relu" && m701SizeBucket(w) === "medium") ?? allTrain[allTrain.length - 1]!;
  const matrixWorkloads = [smallTrain, mediumTrain];

  const root = path.join("/tmp", `m701-train-${trainingSeed}`);
  mkdirSync(root, { recursive: true });

  const entries: M701TrainingEntry[] = [];
  let matrixTrainingCoreMs = 0;

  for (const w of matrixWorkloads) {
    const space = m701MatrixLeverSpace(w, host);
    const wdir = path.join(root, w.workloadId);
    const px = await matrixProxyM701(w, space.candidates.map((c) => c.candidateId), path.join(wdir, "proxy"));
    matrixTrainingCoreMs += px.costCoreMs;
    const ranked = [...px.rows].filter((r) => r.status === "OK").sort((a, b) => a.proxyCost - b.proxyCost);
    const topCand = ranked[0] ? space.candidates.find((c) => c.candidateId === ranked[0]!.candidateId) ?? space.candidates[0]! : space.candidates[0]!;
    const full = await measureM701(w, topCand, wdir, { tag: "train" });
    matrixTrainingCoreMs += full.costMs;
    entries.push({
      workloadId: w.workloadId,
      kernelFamily: w.kernelFamily,
      sizeBucket: m701SizeBucket(w),
      m: w.m,
      n: w.n,
      k: w.k,
      batchCount: w.batchCount,
      flops: m701WorkloadFlops(w),
      candidateId: topCand.candidateId,
      role: "shiyan",
      coreMs: Number(full.costMs.toFixed(3)),
      wallMs: Number(full.wallMs.toFixed(3)),
      answerPassed: full.answerPassed,
    });

    const baseCand = expertCandidate(w);
    const baseFull = await measureM701(w, baseCand, wdir, { tag: "train-base" });
    matrixTrainingCoreMs += baseFull.costMs;
    entries.push({
      workloadId: w.workloadId,
      kernelFamily: w.kernelFamily,
      sizeBucket: m701SizeBucket(w),
      m: w.m,
      n: w.n,
      k: w.k,
      batchCount: w.batchCount,
      flops: m701WorkloadFlops(w),
      candidateId: baseCand.candidateId,
      role: "baseline",
      coreMs: Number(baseFull.costMs.toFixed(3)),
      wallMs: Number(baseFull.wallMs.toFixed(3)),
      answerPassed: baseFull.answerPassed,
    });
  }

  const flopModel = fitFlopModel(entries.filter((e) => e.role === "shiyan"));
  const baselineFlopModel = fitFlopModel(entries.filter((e) => e.role === "baseline"));
  const finishedAtUtc = new Date().toISOString();

  const body = {
    milestone: "M701" as const,
    kind: "M701_PRE_FREEZE_TRAINING_EXPERIENCE" as const,
    evidenceLabel: "CPU_LIVE" as const,
    trainingSeed,
    heldOutSeedKnown: false as const,
    startedAtUtc,
    finishedAtUtc,
    host: {
      cpuModel: fp.cpuModel,
      cpuCount: fp.cpuCount,
      avx512f: host.isa.avx512f,
      openblas: fp.openblas,
      libxsmm: fp.libxsmm,
      kernelSourceSha256: m701KernelSourceSha(),
      matrixHarnessSourceSha256: sha256Text(readFileSync(path.join(HW_DIR, "matrix_trial.c"), "utf8")),
    },
    costs: {
      hostProfileCoreMs: Number(host.profileCostCoreMs.toFixed(3)),
      kernelCompileCoreMs,
      matrixTrainingCoreMs: Number(matrixTrainingCoreMs.toFixed(3)),
    },
    flopModel,
    baselineFlopModel,
    entries,
  };
  const receiptSha256 = sha256Canonical(body);
  const outPath = path.join(process.cwd(), M701_TRAINING_RECEIPT_REL_PATH);
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify({ ...body, receiptSha256 }, null, 2) + "\n", "utf8");
  console.log(`M701 training receipt sealed at ${M701_TRAINING_RECEIPT_REL_PATH} sha256=${receiptSha256}`);
  console.log(`  compile=${kernelCompileCoreMs}ms train=${matrixTrainingCoreMs.toFixed(1)}ms hostProf=${host.profileCostCoreMs.toFixed(2)}ms (total=${(kernelCompileCoreMs + matrixTrainingCoreMs + host.profileCostCoreMs).toFixed(1)}ms, /4=${((kernelCompileCoreMs + matrixTrainingCoreMs + host.profileCostCoreMs) / 4).toFixed(1)}ms)`);
  console.log(`  shiyanFlopModel=${JSON.stringify(flopModel)} baselineFlopModel=${JSON.stringify(baselineFlopModel)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
