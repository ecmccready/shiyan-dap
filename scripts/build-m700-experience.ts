/**
 * M700 pre-freeze training experience builder (CPU_LIVE, matrix subset only).
 * Measures one-time full host compile of matrix_trial_shiyan_m700 + training on M700_TRAINING_SEEDS[0] (70000101),
 * fits FLOP-linear cost models for BOTH Shiyan kernels and the reference free baseline (openblas_dgemm) strictly
 * from training entries (100% billed), and seals m700-training-experience-receipt.json strictly before freeze.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical, sha256Text } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { expertCandidate, HW_DIR, hostFingerprint } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { deriveWorkloads } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { matrixProxyM700, measureM700, type M700FlopCostModel, type M700TrainingEntry } from "../src/lib/optimization-intelligence-plane/m700-engine";
import { ensureM700Binaries, m700KernelSourceSha, m700MatrixLeverSpace, m700SizeBucket, m700WorkloadFlops, readM700HostProfile } from "../src/lib/optimization-intelligence-plane/m700-levers";
import { M700_TRAINING_RECEIPT_REL_PATH, M700_TRAINING_SEEDS } from "../src/lib/optimization-intelligence-plane/m700-protocol";

function fitFlopModel(entries: readonly M700TrainingEntry[]): M700FlopCostModel {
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
  const host = readM700HostProfile();
  const fp = hostFingerprint();

  ensureM700Binaries();
  const tCompile0 = performance.now();
  execFileSync("bash", [path.join(HW_DIR, "build-m700.sh"), "--shiyan-only"], { stdio: "pipe" });
  const kernelCompileCoreMs = Number((performance.now() - tCompile0).toFixed(3));

  const trainingSeed = M700_TRAINING_SEEDS[0]!;
  const matrixWorkloads = deriveWorkloads(trainingSeed, "train").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
  const root = path.join("/tmp", `m700-train-${trainingSeed}`);
  mkdirSync(root, { recursive: true });

  const entries: M700TrainingEntry[] = [];
  let matrixTrainingCoreMs = 0;

  for (const w of matrixWorkloads) {
    const space = m700MatrixLeverSpace(w, host);
    const wdir = path.join(root, w.workloadId);
    const px = await matrixProxyM700(w, space.candidates.map((c) => c.candidateId), path.join(wdir, "proxy"));
    matrixTrainingCoreMs += px.costCoreMs;
    const ranked = [...px.rows].filter((r) => r.status === "OK").sort((a, b) => a.proxyCost - b.proxyCost);
    const topCand = ranked[0] ? space.candidates.find((c) => c.candidateId === ranked[0]!.candidateId) ?? space.candidates[0]! : space.candidates[0]!;
    const full = await measureM700(w, topCand, wdir, { tag: "train" });
    matrixTrainingCoreMs += full.costMs;
    entries.push({
      workloadId: w.workloadId,
      kernelFamily: w.kernelFamily,
      sizeBucket: m700SizeBucket(w),
      m: w.m,
      n: w.n,
      k: w.k,
      batchCount: w.batchCount,
      flops: m700WorkloadFlops(w),
      candidateId: topCand.candidateId,
      role: "shiyan",
      coreMs: Number(full.costMs.toFixed(3)),
      wallMs: Number(full.wallMs.toFixed(3)),
      answerPassed: full.answerPassed,
    });

    const baseCand = expertCandidate(w);
    const baseFull = await measureM700(w, baseCand, wdir, { tag: "train-base" });
    matrixTrainingCoreMs += baseFull.costMs;
    entries.push({
      workloadId: w.workloadId,
      kernelFamily: w.kernelFamily,
      sizeBucket: m700SizeBucket(w),
      m: w.m,
      n: w.n,
      k: w.k,
      batchCount: w.batchCount,
      flops: m700WorkloadFlops(w),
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
    milestone: "M700" as const,
    kind: "M700_PRE_FREEZE_TRAINING_EXPERIENCE" as const,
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
      kernelSourceSha256: m700KernelSourceSha(),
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
  const outPath = path.join(process.cwd(), M700_TRAINING_RECEIPT_REL_PATH);
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify({ ...body, receiptSha256 }, null, 2) + "\n", "utf8");
  console.log(`M700 training receipt sealed at ${M700_TRAINING_RECEIPT_REL_PATH} sha256=${receiptSha256}`);
  console.log(`  compile=${kernelCompileCoreMs}ms train=${matrixTrainingCoreMs.toFixed(1)}ms hostProf=${host.profileCostCoreMs.toFixed(2)}ms`);
  console.log(`  shiyanFlopModel=${JSON.stringify(flopModel)} baselineFlopModel=${JSON.stringify(baselineFlopModel)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
