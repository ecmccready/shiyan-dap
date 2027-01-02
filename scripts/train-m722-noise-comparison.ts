/**
 * M722 Training-Only Noise Floor Comparison (seeds 72200101..72200104 ONLY):
 * Compares old M711 A/A noise floor vs new M722 low-noise A/A noise floor per regime,
 * plus measurement time overhead. Never touches dev (722009xx) or held-out seeds.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import type { MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { deriveWorkloads } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { measureM711Aa } from "../src/lib/optimization-intelligence-plane/m711-engine";
import { ensureM711Binaries } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { m712RegimeFor } from "../src/lib/optimization-intelligence-plane/m712-archive";
import {
  exactWilcoxonLowerCriticalIndex,
  M722_MEASUREMENT_CONFIG,
  measureM722Aa,
} from "../src/lib/optimization-intelligence-plane/m722-engine";

const TRAINING_SEEDS = [72200101, 72200102, 72200103, 72200104] as const;

async function main(): Promise<void> {
  ensureM711Binaries();
  const crit16 = exactWilcoxonLowerCriticalIndex(16, 0.02);
  const crit24 = exactWilcoxonLowerCriticalIndex(M722_MEASUREMENT_CONFIG.interleavedBlocks, 0.02);
  console.log("Wilcoxon n=16:", crit16, "| n=" + M722_MEASUREMENT_CONFIG.interleavedBlocks + ":", crit24);

  const root = "/tmp/m722-train-noise";
  mkdirSync(root, { recursive: true });

  const rows: {
    seed: number;
    workloadId: string;
    regime: string;
    shape: string;
    oldNoiseFloorPct: number;
    oldWallMs: number;
    newNoiseFloorPct: number;
    newWallMs: number;
    newTrialCoreMs: number;
  }[] = [];

  for (const seed of TRAINING_SEEDS) {
    const ws = deriveWorkloads(seed, "heldout").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
    for (let wi = 0; wi < ws.length; wi++) {
      const w = ws[wi]!;
      const regime = m712RegimeFor(w);
      const shape = w.m + "x" + w.n + "x" + w.k + " b=" + w.batchCount;
      const t0 = performance.now();
      const oldAa = await measureM711Aa(w, path.join(root, "old-" + w.workloadId), seed + wi * 31);
      const oldWallMs = Math.round((performance.now() - t0) * 10) / 10;
      const newAa = await measureM722Aa(w, path.join(root, "new-" + w.workloadId), seed + wi * 31);
      rows.push({
        seed,
        workloadId: w.workloadId,
        regime,
        shape,
        oldNoiseFloorPct: oldAa.noiseFloorPct,
        oldWallMs,
        newNoiseFloorPct: newAa.noiseFloorPct,
        newWallMs: newAa.elapsedWallMs,
        newTrialCoreMs: newAa.totalTrialCoreMs,
      });
      console.log(
        "  " + w.workloadId.padEnd(28) + " " + regime.padEnd(18) +
          " oldAA=" + oldAa.noiseFloorPct.toFixed(2).padStart(6) + "% (" + (oldWallMs / 1000).toFixed(1) + "s)" +
          " -> newAA=" + newAa.noiseFloorPct.toFixed(2).padStart(6) + "% (" + (newAa.elapsedWallMs / 1000).toFixed(1) + "s)",
      );
    }
  }

  const regimes = [...new Set(rows.map((r) => r.regime))];
  const byRegime: Record<string, {
    count: number;
    oldMeanPct: number;
    oldMaxPct: number;
    newMeanPct: number;
    newMaxPct: number;
    oldMeanWallSec: number;
    newMeanWallSec: number;
  }> = {};

  console.log("\n=== PER-REGIME SUMMARY (training seeds 72200101..72200104) ===");
  for (const reg of regimes) {
    const sub = rows.filter((r) => r.regime === reg);
    const oldMean = sub.reduce((a, r) => a + r.oldNoiseFloorPct, 0) / sub.length;
    const oldMax = Math.max(...sub.map((r) => r.oldNoiseFloorPct));
    const newMean = sub.reduce((a, r) => a + r.newNoiseFloorPct, 0) / sub.length;
    const newMax = Math.max(...sub.map((r) => r.newNoiseFloorPct));
    const oldWall = sub.reduce((a, r) => a + r.oldWallMs, 0) / sub.length / 1000;
    const newWall = sub.reduce((a, r) => a + r.newWallMs, 0) / sub.length / 1000;
    byRegime[reg] = {
      count: sub.length,
      oldMeanPct: Math.round(oldMean * 100) / 100,
      oldMaxPct: Math.round(oldMax * 100) / 100,
      newMeanPct: Math.round(newMean * 100) / 100,
      newMaxPct: Math.round(newMax * 100) / 100,
      oldMeanWallSec: Math.round(oldWall * 100) / 100,
      newMeanWallSec: Math.round(newWall * 100) / 100,
    };
    console.log(
      "  " + reg.padEnd(18) +
        " old mean=" + oldMean.toFixed(2) + "% (max=" + oldMax.toFixed(2) + "%, " + oldWall.toFixed(1) + "s)" +
        " -> new mean=" + newMean.toFixed(2) + "% (max=" + newMax.toFixed(2) + "%, " + newWall.toFixed(1) + "s)",
    );
  }

  const body = {
    milestone: "M722",
    kind: "M722_TRAINING_NOISE_FLOOR_COMPARISON",
    evidenceLabel: "CPU_LIVE",
    generatedAtUtc: new Date().toISOString(),
    trainingSeeds: TRAINING_SEEDS,
    measurementConfig: M722_MEASUREMENT_CONFIG,
    wilcoxonComparison: { m711N16: crit16, m722N24: crit24 },
    byRegime,
    rows,
  };
  const receipt = { ...body, receiptSha256: sha256Canonical(body) };
  const outPath = path.join(
    process.cwd(),
    "src/lib/optimization-intelligence-plane/receipts/m722-training-noise-comparison.json",
  );
  writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");
  execFileSync("rm", ["-rf", root]);
  console.log("Sealed training noise comparison at", outPath, "sha256=" + receipt.receiptSha256);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
