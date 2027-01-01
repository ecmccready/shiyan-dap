/**
 * M697 pre-freeze training experience builder (CPU_LIVE, matrix subset only).
 * Measures one-time host compile of matrix_trial_shiyan + training on M697_TRAINING_SEEDS[0] (69700101),
 * seals m697-training-experience-receipt.json before any held-out seed is drawn.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical, sha256Text } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { HW_DIR, hostFingerprint } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { deriveWorkloads } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { matrixProxyM697, measureM697, type M697TrainingEntry } from "../src/lib/optimization-intelligence-plane/m697-engine";
import { ensureM697Binaries, m697KernelSourceSha, m697MatrixLeverSpace, m697SizeBucket, readM697HostProfile } from "../src/lib/optimization-intelligence-plane/m697-levers";
import { M697_TRAINING_RECEIPT_REL_PATH, M697_TRAINING_SEEDS } from "../src/lib/optimization-intelligence-plane/m697-protocol";

async function main(): Promise<void> {
  const startedAtUtc = new Date().toISOString();
  const host = readM697HostProfile();
  const fp = hostFingerprint();

  // Build baseline binaries once (not billed to Shiyan), then measure Shiyan binary compile time honestly.
  ensureM697Binaries();
  const tCompile0 = performance.now();
  execFileSync("bash", [path.join(HW_DIR, "build-m697.sh"), "--shiyan-only"], { stdio: "pipe" });
  const kernelCompileCoreMs = Number((performance.now() - tCompile0).toFixed(3));

  const trainingSeed = M697_TRAINING_SEEDS[0]!;
  const matrixWorkloads = deriveWorkloads(trainingSeed, "train").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
  const root = path.join("/tmp", `m697-train-${trainingSeed}`);
  mkdirSync(root, { recursive: true });

  const entries: M697TrainingEntry[] = [];
  let matrixTrainingCoreMs = 0;

  for (const w of matrixWorkloads) {
    const space = m697MatrixLeverSpace(w, host);
    const wdir = path.join(root, w.workloadId);
    const px = await matrixProxyM697(w, space.candidates.map((c) => c.candidateId), path.join(wdir, "proxy"));
    matrixTrainingCoreMs += px.costCoreMs;
    const ranked = [...px.rows].filter((r) => r.status === "OK").sort((a, b) => a.proxyCost - b.proxyCost);
    const top = ranked[0] ? space.candidates.find((c) => c.candidateId === ranked[0]!.candidateId) ?? space.candidates[0]! : space.candidates[0]!;
    const full = await measureM697(w, top, path.join(wdir, "full"));
    matrixTrainingCoreMs += full.costMs;
    entries.push({
      workloadId: w.workloadId,
      kernelFamily: w.kernelFamily,
      sizeBucket: m697SizeBucket(w),
      m: w.m,
      n: w.n,
      k: w.k,
      batchCount: w.batchCount,
      candidateId: top.candidateId,
      coreMs: Number(full.costMs.toFixed(4)),
      wallMs: Number(full.wallMs.toFixed(4)),
      answerPassed: full.answerPassed,
    });
    console.error(`[M697 train] ${w.workloadId} -> ${top.candidateId} coreMs=${full.costMs.toFixed(2)} pass=${full.answerPassed}`);
  }

  const finishedAtUtc = new Date().toISOString();
  const body = {
    milestone: "M697" as const,
    kind: "M697_PRE_FREEZE_TRAINING_EXPERIENCE" as const,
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
      kernelSourceSha256: m697KernelSourceSha(),
      matrixHarnessSourceSha256: sha256Text(readFileSync(path.join(HW_DIR, "matrix_trial.c"), "utf8")),
    },
    costs: {
      hostProfileCoreMs: host.profileCostCoreMs,
      kernelCompileCoreMs,
      matrixTrainingCoreMs: Number(matrixTrainingCoreMs.toFixed(3)),
    },
    entries,
  };
  const receiptSha256 = sha256Canonical(body);
  const outPath = path.join(process.cwd(), M697_TRAINING_RECEIPT_REL_PATH);
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify({ ...body, receiptSha256 }, null, 2) + "\n", "utf8");
  console.log(`M697 training experience sealed: ${M697_TRAINING_RECEIPT_REL_PATH} compile=${kernelCompileCoreMs}ms train=${matrixTrainingCoreMs.toFixed(1)}ms sha256=${receiptSha256}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
