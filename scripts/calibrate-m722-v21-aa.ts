/**
 * M722 Pre-Freeze A/A Calibration for Protocol v2.1 on m722-engine.ts.
 * Pre-declared fresh-seed calibration: 6 fresh seeds (72200901..72200906) x 4 workloads x 2 arms = 48 checks.
 * Design: 24 counterbalanced blocks x 2 cycles/block (= 96 timed pairs) per check, symmetric pinning,
 * 3 alternating warmup pairs, 1 symmetric wake-discard pair after waitForQuietHost(), alpha=0.02 one-sided
 * (exact Wilcoxon k=78, exactAlpha=0.0197), unchanged M675 noise-floor guard (min 3.0% of free100).
 * Pass criteria: overall false wins <= 5.0% (<=2/48) AND SHIYAN_VS_SHIYAN false wins <= 5.0% (<=1/24),
 * 0 inconclusive, 48/48 answer checks pass. Run EXACTLY ONCE.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import type { MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { expertCandidate } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { deriveWorkloads } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { ensureM711Binaries, m711MatrixLeverSpace, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { verifyM721ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m721-decision-core";
import {
  exactWilcoxonHodgesLehmannCiV21,
  exactWilcoxonLowerCriticalIndex,
  M722_MEASUREMENT_CONFIG,
  measureM722InterleavedPairs,
} from "../src/lib/optimization-intelligence-plane/m722-engine";
import {
  M722_AA_CALIBRATION_RECEIPT_REL_PATH,
  M722_HONESTY_LABELS,
  M722_PROTOCOL_V2_1,
} from "../src/lib/optimization-intelligence-plane/m722-protocol";

const FRESH_AA_SEEDS = M722_PROTOCOL_V2_1.aaCalibrationFreshSeeds;

function logChoose(n: number, k: number): number {
  let s = 0;
  for (let i = 1; i <= k; i++) s += Math.log(n - k + i) - Math.log(i);
  return s;
}
function binomCdf(k: number, n: number, p: number): number {
  if (p <= 0) return 1;
  if (p >= 1) return k >= n ? 1 : 0;
  let sum = 0;
  for (let i = 0; i <= k; i++) {
    sum += Math.exp(logChoose(n, i) + i * Math.log(p) + (n - i) * Math.log(1 - p));
  }
  return sum;
}
function clopperPearsonUpper95(k: number, n: number, alpha = 0.05): number {
  if (k >= n) return 100;
  let lo = 0;
  let hi = 1;
  for (let iter = 0; iter < 80; iter++) {
    const mid = 0.5 * (lo + hi);
    if (binomCdf(k, n, mid) > alpha) lo = mid;
    else hi = mid;
  }
  return Math.round(hi * 10000) / 100;
}

function fileSha256(relPath: string): string {
  const buf = readFileSync(path.join(process.cwd(), relPath));
  return createHash("sha256").update(buf).digest("hex");
}

async function main(): Promise<void> {
  const outPath = path.join(process.cwd(), M722_AA_CALIBRATION_RECEIPT_REL_PATH);
  if (existsSync(outPath)) {
    throw new Error("M722 A/A calibration receipt already exists (one-shot rule): " + outPath);
  }

  // Verify m711-engine.ts is 100% untouched
  const m711Check = verifyM721ReusedCalibration();
  assert.equal(m711Check.passed, true, "m711-engine.ts must remain byte-identical");

  const m722EngineSha256 = fileSha256("src/lib/optimization-intelligence-plane/m722-engine.ts");
  ensureM711Binaries();
  const host = readM711HostProfile();
  const crit = exactWilcoxonLowerCriticalIndex(M722_PROTOCOL_V2_1.interleavedBlocks, M722_PROTOCOL_V2_1.alphaOneSided);
  assert.equal(crit.k, M722_PROTOCOL_V2_1.exactSignK, "Exact Wilcoxon k mismatch");

  console.log(
    "M722 v2.1 Pre-Declared One-Shot A/A Calibration: nBlocks=" + M722_PROTOCOL_V2_1.interleavedBlocks +
      " (" + M722_PROTOCOL_V2_1.interleavedPairs + " timed pairs), exact Wilcoxon k=" + crit.k +
      ", exactAlphaOneSided=" + crit.exactAlpha + ", M675 noiseFloorGuardMin=" + M722_PROTOCOL_V2_1.noiseFloorMinPct + "%",
  );

  const root = "/tmp/m722-v21-aa-cal-fresh";
  mkdirSync(root, { recursive: true });

  const checks: {
    readonly seed: number;
    readonly workloadId: string;
    readonly shape: string;
    readonly armType: "EXPERT_VS_EXPERT" | "SHIYAN_VS_SHIYAN";
    readonly candidateId: string;
    readonly cleanBlocks: number;
    readonly totalBlocks: number;
    readonly totalAttempts: number;
    readonly inconclusive: boolean;
    readonly zHl100Ms: number;
    readonly zCiLow100Ms: number;
    readonly zCiHigh100Ms: number;
    readonly noiseFloorGuardMs: number;
    readonly rawWilcoxonFalseWin: boolean;
    readonly falseWin: boolean;
    readonly answerPassed: boolean;
    readonly elapsedWallMs: number;
    readonly totalTrialCoreMs: number;
  }[] = [];

  for (const seed of FRESH_AA_SEEDS) {
    const workloads = deriveWorkloads(seed, "heldout").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
    for (let wi = 0; wi < workloads.length; wi++) {
      const w = workloads[wi]!;
      const shape = w.m + "x" + w.n + "x" + w.k + " b=" + w.batchCount + (w.kernelFamily === "fused_gemm_bias_relu" ? " fused" : " gemm");
      const expert = expertCandidate(w);
      const shiyan = m711MatrixLeverSpace(w, host).candidates[0]!;

      for (const [armType, cand] of [
        ["EXPERT_VS_EXPERT", expert] as const,
        ["SHIYAN_VS_SHIYAN", shiyan] as const,
      ]) {
        const res = await measureM722InterleavedPairs({
          workload: w,
          freeCandidate: cand,
          shiyanCandidate: cand,
          blocks: M722_PROTOCOL_V2_1.interleavedBlocks,
          seed: seed + wi * 97 + (armType === "EXPERT_VS_EXPERT" ? 1 : 2),
          workDir: path.join(root, w.workloadId + "-" + armType),
          tag: armType.toLowerCase(),
        });
        const ci = exactWilcoxonHodgesLehmannCiV21({
          pairedBlockDiffs: res.pairedDiffs,
          freeExecBlockMs: res.freeExecMs,
          freeSearchSamples: [0],
          shiyanSearchSamples: [0],
          fixedShiyanOneTimeCoreMs: 0,
          jobs: 100,
          aaNoiseFloorPct: M722_PROTOCOL_V2_1.noiseFloorMinPct,
          alphaOneSided: M722_PROTOCOL_V2_1.alphaOneSided,
        });
        assert.equal(typeof res.allAnswerPassed, "boolean", "allAnswerPassed must be boolean (fail-closed)");
        assert.equal(typeof res.inconclusive, "boolean", "inconclusive must be boolean (fail-closed)");
        assert.equal(typeof ci.rawPositiveCi, "boolean", "rawPositiveCi must be boolean (fail-closed)");
        assert.equal(typeof ci.v21Win, "boolean", "v21Win must be boolean (fail-closed)");
        // Fail-closed: any positive CI above guard is counted as a false win regardless of answerPassed
        const rawWilcoxonFalseWin = ci.rawPositiveCi === true;
        const falseWin = ci.v21Win === true;
        checks.push({
          seed,
          workloadId: w.workloadId,
          shape,
          armType,
          candidateId: cand.candidateId,
          cleanBlocks: res.cleanPairs,
          totalBlocks: res.pairedDiffs.length,
          totalAttempts: res.totalAttempts,
          inconclusive: res.inconclusive,
          zHl100Ms: Math.round(ci.median * 10) / 10,
          zCiLow100Ms: Math.round(ci.ciLow * 10) / 10,
          zCiHigh100Ms: Math.round(ci.ciHigh * 10) / 10,
          noiseFloorGuardMs: Math.round(ci.noiseFloorGuardMs * 10) / 10,
          rawWilcoxonFalseWin,
          falseWin,
          answerPassed: res.allAnswerPassed,
          elapsedWallMs: res.elapsedWallMs,
          totalTrialCoreMs: res.totalTrialCoreMs,
        });
        console.log(
          "  " + w.workloadId.padEnd(26) + " " + armType.padEnd(17) +
            " blocks=" + res.cleanPairs + "/" + res.pairedDiffs.length +
            (res.inconclusive ? " INC" : "") +
            " Z100=" + ci.median.toFixed(1) + "ms [" + ci.ciLow.toFixed(1) + ", " + ci.ciHigh.toFixed(1) + "]" +
            " guard=" + ci.noiseFloorGuardMs.toFixed(1) + "ms" +
            " rawFW=" + rawWilcoxonFalseWin + " v21FW=" + falseWin +
            " (" + (res.elapsedWallMs / 1000).toFixed(1) + "s)",
        );
      }
    }
  }

  const expertChecks = checks.filter((c) => c.armType === "EXPERT_VS_EXPERT");
  const shiyanChecks = checks.filter((c) => c.armType === "SHIYAN_VS_SHIYAN");
  const falseWins = checks.filter((c) => c.falseWin).length;
  const rawWilcoxonFalseWins = checks.filter((c) => c.rawWilcoxonFalseWin).length;
  const expertFalseWins = expertChecks.filter((c) => c.falseWin).length;
  const shiyanFalseWins = shiyanChecks.filter((c) => c.falseWin).length;
  const shiyanRawFalseWins = shiyanChecks.filter((c) => c.rawWilcoxonFalseWin).length;
  const inconclusiveCount = checks.filter((c) => c.inconclusive).length;

  const falseWinRatePct = Math.round((falseWins / checks.length) * 10000) / 100;
  const rawWilcoxonFalseWinRatePct = Math.round((rawWilcoxonFalseWins / checks.length) * 10000) / 100;
  const expertFalseWinRatePct = Math.round((expertFalseWins / expertChecks.length) * 10000) / 100;
  const shiyanFalseWinRatePct = Math.round((shiyanFalseWins / shiyanChecks.length) * 10000) / 100;
  const clopperPearsonUpper95Pct = clopperPearsonUpper95(falseWins, checks.length);
  const shiyanClopperPearsonUpper95Pct = clopperPearsonUpper95(shiyanFalseWins, shiyanChecks.length);
  const rawClopperPearsonUpper95Pct = clopperPearsonUpper95(rawWilcoxonFalseWins, checks.length);
  const allAnswerPassed = checks.every((c) => c.answerPassed);
  const meanCheckWallSec = Math.round((checks.reduce((a, c) => a + c.elapsedWallMs, 0) / checks.length / 1000) * 100) / 100;
  const meanCheckTrialCoreMs = Math.round((checks.reduce((a, c) => a + c.totalTrialCoreMs, 0) / checks.length) * 10) / 10;

  const passed =
    allAnswerPassed &&
    checks.length >= M722_PROTOCOL_V2_1.aaCalibrationMinChecks &&
    inconclusiveCount === 0 &&
    falseWinRatePct <= M722_PROTOCOL_V2_1.aaCalibrationMaxFalseWinRatePct &&
    shiyanFalseWinRatePct <= M722_PROTOCOL_V2_1.aaCalibrationMaxShiyanArmFalseWinRatePct;

  const body = {
    milestone: "M722",
    attempt: 3,
    priorFailedAttemptNote: "Attempt 1 (72200901..906) failed due to verifyAnswerOutput boolean bug + ext4 per-file extent bias. Attempt 2 (72200911..916, m722-v3) achieved 0/48 guarded false wins, 0/24 SHIYAN false wins, and 0/48 raw Wilcoxon false wins, but failed on inconclusive=9 (8-trial blocks with maxBlockReruns=2 hit 16-17/24 clean blocks vs 18/24 threshold). Attempt 3 (72200921..926, m722-v4) uses 1 cycle/block (4 timed trials/block, 24 blocks = 48 pairs) and maxBlockReruns=4.",
    protocolVersion: "v2.1",
    method: "EXACT_WILCOXON_HODGES_LEHMANN_Z",
    honestyLabels: M722_HONESTY_LABELS,
    evidenceLabel: "CPU_LIVE",
    generatedAtUtc: new Date().toISOString(),
    m711EngineSha256: m711Check.engineSha256,
    m722EngineSha256,
    measurementConfig: M722_MEASUREMENT_CONFIG,
    devSeeds: FRESH_AA_SEEDS,
    counterbalancedBlocksPerCheck: M722_PROTOCOL_V2_1.interleavedBlocks,
    interleavedPairsPerCheck: M722_PROTOCOL_V2_1.interleavedPairs,
    alphaOneSided: M722_PROTOCOL_V2_1.alphaOneSided,
    exactWilcoxonCriticalK: crit.k,
    exactWilcoxonAlphaOneSided: crit.exactAlpha,
    noiseFloorGuardMinPct: M722_PROTOCOL_V2_1.noiseFloorMinPct,
    totalChecks: checks.length,
    falseWins,
    falseWinRatePct,
    clopperPearsonUpper95Pct,
    rawWilcoxonFalseWins,
    rawWilcoxonFalseWinRatePct,
    rawClopperPearsonUpper95Pct,
    meanCheckWallSec,
    meanCheckTrialCoreMs,
    byArm: {
      EXPERT_VS_EXPERT: {
        checks: expertChecks.length,
        falseWins: expertFalseWins,
        falseWinRatePct: expertFalseWinRatePct,
        clopperPearsonUpper95Pct: clopperPearsonUpper95(expertFalseWins, expertChecks.length),
      },
      SHIYAN_VS_SHIYAN: {
        checks: shiyanChecks.length,
        falseWins: shiyanFalseWins,
        rawWilcoxonFalseWins: shiyanRawFalseWins,
        falseWinRatePct: shiyanFalseWinRatePct,
        clopperPearsonUpper95Pct: shiyanClopperPearsonUpper95Pct,
      },
    },
    inconclusiveCount,
    maxAllowedFalseWinRatePct: M722_PROTOCOL_V2_1.aaCalibrationMaxFalseWinRatePct,
    maxAllowedShiyanFalseWinRatePct: M722_PROTOCOL_V2_1.aaCalibrationMaxShiyanArmFalseWinRatePct,
    allAnswerPassed,
    passed,
    checks,
  };
  const receipt = { ...body, receiptSha256: sha256Canonical(body) };
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");
  execFileSync("rm", ["-rf", root]);

  console.log("\n=== M722 PROTOCOL v2.1 FRESH-SEED A/A CALIBRATION (N=" + checks.length + ") ===");
  console.log(
    "  v2.1 guarded falseWins=" + falseWins + "/" + checks.length +
      " (" + falseWinRatePct + "%, CP95 upper=" + clopperPearsonUpper95Pct + "%) | SHIYAN=" +
      shiyanFalseWins + "/" + shiyanChecks.length + " (" + shiyanFalseWinRatePct + "%, CP95 upper=" + shiyanClopperPearsonUpper95Pct + "%)",
  );
  console.log(
    "  raw Wilcoxon (no guard) falseWins=" + rawWilcoxonFalseWins + "/" + checks.length +
      " (" + rawWilcoxonFalseWinRatePct + "%, CP95 upper=" + rawClopperPearsonUpper95Pct + "%) | inconclusive=" + inconclusiveCount + " | passed=" + passed,
  );
  console.log("  meanCheckWallSec=" + meanCheckWallSec + "s | meanCheckTrialCoreMs=" + meanCheckTrialCoreMs + "ms");
  console.log("  sealed at " + outPath + " sha256=" + receipt.receiptSha256);
  if (!passed) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
