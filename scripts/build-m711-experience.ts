/**
 * Build the M711 pre-freeze training experience receipt (CPU_LIVE).
 * Uses ONLY training seed 70200101 (never any held-out or dev seed) and measures EVERY live millisecond
 * of host profiling, compact single-function MR=8 kernel compilation (with -O3 matrix_trial.c), and
 * targeted 2-workload training (batched_gemm:small + fused_gemm_bias_relu:medium).
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical, sha256Text } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { HW_DIR } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { deriveWorkloads } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { measureM711, type M711FlopCostModel, type M711TrainingEntry } from "../src/lib/optimization-intelligence-plane/m711-engine";
import { resolveM711KernelBinary } from "../src/lib/optimization-intelligence-plane/m711-cache";
import { m711KernelSourceSha, m711MatrixLeverSpace, m711SizeBucket, m711WorkloadFlops, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { M711_TRAINING_RECEIPT_REL_PATH, M711_TRAINING_SEEDS } from "../src/lib/optimization-intelligence-plane/m711-protocol";

function fitFlopModel(points: readonly { readonly gflops: number; readonly coreMs: number }[]): M711FlopCostModel {
  if (points.length === 0) return { interceptCoreMs: 8, slopeCoreMsPerGflop: 0 };
  if (points.length === 1) return { interceptCoreMs: Math.round(points[0]!.coreMs * 10_000) / 10_000, slopeCoreMsPerGflop: 0 };
  const n = points.length;
  const mx = points.reduce((a, p) => a + p.gflops, 0) / n;
  const my = points.reduce((a, p) => a + p.coreMs, 0) / n;
  let num = 0;
  let den = 0;
  for (const p of points) {
    num += (p.gflops - mx) * (p.coreMs - my);
    den += (p.gflops - mx) * (p.gflops - mx);
  }
  const slope = den > 1e-12 ? Math.max(0, num / den) : 0;
  const intercept = Math.max(1, my - slope * mx);
  return {
    interceptCoreMs: Math.round(intercept * 10_000) / 10_000,
    slopeCoreMsPerGflop: Math.round(slope * 10_000) / 10_000,
  };
}

function dpkgVersion(pkg: string): string {
  try {
    return execFileSync("dpkg-query", ["-W", "-f=${Package} ${Version}", pkg], { encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
}

async function main(): Promise<void> {
  const startedAtUtc = new Date().toISOString();
  const trainingSeed = M711_TRAINING_SEEDS[0];

  const tProf = performance.now();
  const host = readM711HostProfile();
  const hostProfileCoreMs = Math.round((performance.now() - tProf) * 1000) / 1000;

  // Build baseline binaries first (not billed to Shiyan experience), then cleanly compile Shiyan's binary
  // from scratch and bill 100% of its live compile time.
  execFileSync("bash", [path.join(HW_DIR, "build-m711.sh")], { stdio: "pipe" });
  const coldCache = resolveM711KernelBinary({ forceColdMiss: true });
  const warmCache = resolveM711KernelBinary({ forceColdMiss: false });
  if (warmCache.status !== "WARM_HIT" || warmCache.warmHitCompileCoreMs !== 0) {
    throw new Error("Expected WARM_HIT on second lookup of identical host+source hash");
  }
  const kernelCompileCoreMs = coldCache.coldMissCompileCoreMs;

  const allTrainWorkloads = deriveWorkloads(trainingSeed, "train").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
  const workloads = allTrainWorkloads.filter(
    (w) =>
      (w.kernelFamily === "batched_gemm" && m711SizeBucket(w) === "small") ||
      (w.kernelFamily === "fused_gemm_bias_relu" && m711SizeBucket(w) === "medium"),
  );
  if (workloads.length !== 2) throw new Error(`Expected 2 targeted training workloads, got ${workloads.length}`);

  const root = path.join("/tmp", `m711-train-${trainingSeed}`);
  mkdirSync(root, { recursive: true });

  const entries: M711TrainingEntry[] = [];
  let matrixTrainingCoreMs = 0;

  for (const w of workloads) {
    const space = m711MatrixLeverSpace(w, host);
    const wdir = path.join(root, w.workloadId);
    if (space.candidates.length === 0) throw new Error(`No surviving M711 candidate for ${w.workloadId}`);
    const shiyanRuns = [];
    for (const cand of space.candidates) {
      const m = await measureM711(w, cand, wdir, { tag: `train-${cand.candidateId}` });
      matrixTrainingCoreMs += m.costMs;
      shiyanRuns.push({ cand, m });
    }
    const passingShiyan = shiyanRuns.filter((r) => r.m.answerPassed);
    const bestShiyan = (passingShiyan.length > 0 ? passingShiyan : shiyanRuns).reduce((a, b) => (a.m.costMs <= b.m.costMs ? a : b));
    entries.push({
      workloadId: w.workloadId,
      kernelFamily: w.kernelFamily,
      sizeBucket: m711SizeBucket(w),
      m: w.m,
      n: w.n,
      k: w.k,
      batchCount: w.batchCount,
      flops: m711WorkloadFlops(w),
      candidateId: bestShiyan.cand.candidateId,
      role: "shiyan",
      coreMs: Math.round(bestShiyan.m.costMs * 1000) / 1000,
      wallMs: Math.round(bestShiyan.m.wallMs * 1000) / 1000,
      answerPassed: bestShiyan.m.answerPassed,
    });

    // Baseline is measured live by each arm's own billed fallback probe (no stale FLOP-model drift).
  }

  matrixTrainingCoreMs = Math.round(matrixTrainingCoreMs * 1000) / 1000;
  rmSync(root, { recursive: true, force: true });

  const shiyanPts = entries.filter((e) => e.role === "shiyan" && e.answerPassed).map((e) => ({ gflops: e.flops / 1e9, coreMs: e.coreMs }));
  const basePts = entries.filter((e) => e.role === "baseline" && e.answerPassed).map((e) => ({ gflops: e.flops / 1e9, coreMs: e.coreMs }));

  const body = {
    milestone: "M711" as const,
    kind: "M711_PRE_FREEZE_TRAINING_EXPERIENCE" as const,
    evidenceLabel: "CPU_LIVE" as const,
    trainingSeed,
    heldOutSeedKnown: false as const,
    startedAtUtc,
    finishedAtUtc: new Date().toISOString(),
    host: {
      cpuModel: os.cpus()[0]?.model ?? "unknown",
      cpuCount: os.cpus().length,
      avx512f: host.isa.avx512f,
      openblas: `Debian ${dpkgVersion("libopenblas-dev")}`,
      libxsmm: `Debian ${dpkgVersion("libxsmm-dev")}`,
      kernelSourceSha256: m711KernelSourceSha(),
      matrixHarnessSourceSha256: sha256Text(readFileSync(path.join(HW_DIR, "matrix_trial.c"), "utf8")),
    },
    costs: {
      hostProfileCoreMs,
      kernelCompileCoreMs,
      matrixTrainingCoreMs,
    },
    flopModel: fitFlopModel(shiyanPts),
    baselineFlopModel: fitFlopModel(basePts),
    entries,
  };
  const receiptSha256 = sha256Canonical(body);
  const outPath = path.join(process.cwd(), M711_TRAINING_RECEIPT_REL_PATH);
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify({ ...body, receiptSha256 }, null, 2) + "\n", "utf8");
  const totalLive = hostProfileCoreMs + kernelCompileCoreMs + matrixTrainingCoreMs;
  console.log(`Built M711 training receipt at ${outPath} sha256=${receiptSha256}`);
  console.log(`  hostProfile=${hostProfileCoreMs}ms compile=${kernelCompileCoreMs}ms train=${matrixTrainingCoreMs}ms totalLive=${totalLive.toFixed(1)}ms amortized4=${(totalLive / 4).toFixed(1)}ms`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
