/**
 * M698 pre-freeze training experience builder (CPU_LIVE, matrix subset only).
 * Measures one-time full host compile of matrix_trial_shiyan_m698 + training on M698_TRAINING_SEEDS[0] (69800101),
 * fits a simple FLOP-linear cost model on training entries only, and seals m698-training-experience-receipt.json
 * strictly before any held-out seed is drawn.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical, sha256Text } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { HW_DIR, hostFingerprint } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { deriveWorkloads } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { matrixProxyM698, measureM698, type M698FlopCostModel, type M698TrainingEntry } from "../src/lib/optimization-intelligence-plane/m698-engine";
import { ensureM698Binaries, m698KernelSourceSha, m698MatrixLeverSpace, m698SizeBucket, m698WorkloadFlops, readM698HostProfile } from "../src/lib/optimization-intelligence-plane/m698-levers";
import { M698_TRAINING_RECEIPT_REL_PATH, M698_TRAINING_SEEDS } from "../src/lib/optimization-intelligence-plane/m698-protocol";

function fitFlopModel(entries: readonly M698TrainingEntry[]): M698FlopCostModel {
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
  const host = readM698HostProfile();
  const fp = hostFingerprint();

  ensureM698Binaries();
  const tCompile0 = performance.now();
  execFileSync("bash", [path.join(HW_DIR, "build-m698.sh"), "--shiyan-only"], { stdio: "pipe" });
  const kernelCompileCoreMs = Number((performance.now() - tCompile0).toFixed(3));

  const trainingSeed = M698_TRAINING_SEEDS[0]!;
  const matrixWorkloads = deriveWorkloads(trainingSeed, "train").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
  const root = path.join("/tmp", `m698-train-${trainingSeed}`);
  mkdirSync(root, { recursive: true });

  const entries: M698TrainingEntry[] = [];
  let matrixTrainingCoreMs = 0;

  for (const w of matrixWorkloads) {
    const space = m698MatrixLeverSpace(w, host);
    const wdir = path.join(root, w.workloadId);
    const px = await matrixProxyM698(w, space.candidates.map((c) => c.candidateId), path.join(wdir, "proxy"));
    matrixTrainingCoreMs += px.costCoreMs;
    const ranked = [...px.rows].filter((r) => r.status === "OK").sort((a, b) => a.proxyCost - b.proxyCost);
    const top = ranked[0] ? space.candidates.find((c) => c.candidateId === ranked[0]!.candidateId) ?? space.candidates[0]! : space.candidates[0]!;
    const full = await measureM698(w, top, path.join(wdir, "full"));
    matrixTrainingCoreMs += full.costMs;
    entries.push({
      workloadId: w.workloadId,
      kernelFamily: w.kernelFamily,
      sizeBucket: m698SizeBucket(w),
      m: w.m,
      n: w.n,
      k: w.k,
      batchCount: w.batchCount,
      flops: m698WorkloadFlops(w),
      candidateId: top.candidateId,
      coreMs: Number(full.costMs.toFixed(4)),
      wallMs: Number(full.wallMs.toFixed(4)),
      answerPassed: full.answerPassed,
    });
    console.error(`[M698 train] ${w.workloadId} -> ${top.candidateId} coreMs=${full.costMs.toFixed(2)} pass=${full.answerPassed}`);
  }

  const flopModel = fitFlopModel(entries);
  const finishedAtUtc = new Date().toISOString();
  const body = {
    milestone: "M698" as const,
    kind: "M698_PRE_FREEZE_TRAINING_EXPERIENCE" as const,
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
      kernelSourceSha256: m698KernelSourceSha(),
      matrixHarnessSourceSha256: sha256Text(readFileSync(path.join(HW_DIR, "matrix_trial.c"), "utf8")),
    },
    costs: {
      hostProfileCoreMs: host.profileCostCoreMs,
      kernelCompileCoreMs,
      matrixTrainingCoreMs: Number(matrixTrainingCoreMs.toFixed(3)),
    },
    flopModel,
    entries,
  };
  const receiptSha256 = sha256Canonical(body);
  const outPath = path.join(process.cwd(), M698_TRAINING_RECEIPT_REL_PATH);
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify({ ...body, receiptSha256 }, null, 2) + "\n", "utf8");
  console.log(`M698 training experience sealed: ${M698_TRAINING_RECEIPT_REL_PATH} compile=${kernelCompileCoreMs}ms train=${matrixTrainingCoreMs.toFixed(1)}ms flopModel=${JSON.stringify(flopModel)} sha256=${receiptSha256}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
