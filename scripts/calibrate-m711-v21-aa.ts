/**
 * M711 Pre-Freeze A/A Calibration for Protocol v2.1 (Exact Wilcoxon Signed-Rank Hodges-Lehmann CI + M675 Noise-Floor Guard).
 * Pre-declared fresh-seed calibration: 6 fresh dev seeds (71100901..71100906) x 4 workloads x 2 arms = 48 checks.
 * Design: 16 exact 50/50 counterbalanced (AB,BA)/(BA,AB) blocks (= 32 true interleaved pairs) per check,
 * symmetric waitForQuiet=true on both halves, alpha=0.02 one-sided, M675 noise-floor guard (min 3.0% of free100).
 * Pass criteria: overall false wins <= 5.0% (<=2/48) AND SHIYAN_VS_SHIYAN false wins <= 5.0% (<=1/24),
 * 0 inconclusive, 48/48 answer checks pass. Run EXACTLY ONCE.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import type { MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { expertCandidate } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { deriveWorkloads } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import {
  exactWilcoxonHodgesLehmannCiV21,
  exactWilcoxonLowerCriticalIndex,
  measureM711InterleavedPairs,
} from "../src/lib/optimization-intelligence-plane/m711-engine";
import { ensureM711Binaries, m711MatrixLeverSpace, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { M711_PROTOCOL_V2_1 } from "../src/lib/optimization-intelligence-plane/m711-protocol";

const FRESH_AA_SEEDS = M711_PROTOCOL_V2_1.aaCalibrationFreshSeeds;
const PAIRS_PER_AA = M711_PROTOCOL_V2_1.interleavedPairs; // 32 interleaved pairs = 16 counterbalanced blocks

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

async function main(): Promise<void> {
  ensureM711Binaries();
  const host = readM711HostProfile();
  const crit = exactWilcoxonLowerCriticalIndex(M711_PROTOCOL_V2_1.counterbalancedBlocks, M711_PROTOCOL_V2_1.alphaOneSided);
  console.log(
    "M711 v2.1 Pre-Declared Calibration: nBlocks=" + M711_PROTOCOL_V2_1.counterbalancedBlocks +
      " (32 pairs), exact Wilcoxon k=" + crit.k + ", exactAlphaOneSided=" + crit.exactAlpha +
      ", M675 noiseFloorGuardMin=" + M711_PROTOCOL_V2_1.noiseFloorGuardMinPct + "%",
  );

  const root = "/tmp/m711-v21-aa-cal-fresh";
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
        const res = await measureM711InterleavedPairs({
          workload: w,
          freeCandidate: cand,
          shiyanCandidate: cand,
          pairs: PAIRS_PER_AA,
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
          aaNoiseFloorPct: M711_PROTOCOL_V2_1.noiseFloorGuardMinPct,
          alphaOneSided: M711_PROTOCOL_V2_1.alphaOneSided,
        });
        const rawWilcoxonFalseWin = !res.inconclusive && ci.rawPositiveCi && res.allAnswerPassed;
        const falseWin = !res.inconclusive && ci.v21Win && res.allAnswerPassed;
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
        });
        console.log(
          "  " + w.workloadId.padEnd(26) + " " + armType.padEnd(17) +
            " blocks=" + res.cleanPairs + "/" + res.pairedDiffs.length +
            (res.inconclusive ? " INC" : "") +
            " Z100=" + ci.median.toFixed(1) + "ms [" + ci.ciLow.toFixed(1) + ", " + ci.ciHigh.toFixed(1) + "]" +
            " guard=" + ci.noiseFloorGuardMs.toFixed(1) + "ms" +
            " rawFW=" + rawWilcoxonFalseWin + " v21FW=" + falseWin,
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

  const passed =
    allAnswerPassed &&
    checks.length >= M711_PROTOCOL_V2_1.aaCalibrationMinChecks &&
    inconclusiveCount === 0 &&
    falseWinRatePct <= M711_PROTOCOL_V2_1.aaCalibrationMaxFalseWinRatePct &&
    shiyanFalseWinRatePct <= M711_PROTOCOL_V2_1.aaCalibrationMaxShiyanArmFalseWinRatePct;

  const body = {
    milestone: "M711",
    protocolVersion: "v2.1",
    method: M711_PROTOCOL_V2_1.primaryMethod,
    evidenceLabel: "CPU_LIVE",
    generatedAtUtc: new Date().toISOString(),
    devSeeds: FRESH_AA_SEEDS,
    counterbalancedBlocksPerCheck: M711_PROTOCOL_V2_1.counterbalancedBlocks,
    interleavedPairsPerCheck: PAIRS_PER_AA,
    alphaOneSided: M711_PROTOCOL_V2_1.alphaOneSided,
    exactWilcoxonCriticalK: crit.k,
    exactWilcoxonAlphaOneSided: crit.exactAlpha,
    noiseFloorGuardMinPct: M711_PROTOCOL_V2_1.noiseFloorGuardMinPct,
    totalChecks: checks.length,
    falseWins,
    falseWinRatePct,
    clopperPearsonUpper95Pct,
    rawWilcoxonFalseWins,
    rawWilcoxonFalseWinRatePct,
    rawClopperPearsonUpper95Pct,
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
    maxAllowedFalseWinRatePct: M711_PROTOCOL_V2_1.aaCalibrationMaxFalseWinRatePct,
    maxAllowedShiyanFalseWinRatePct: M711_PROTOCOL_V2_1.aaCalibrationMaxShiyanArmFalseWinRatePct,
    allAnswerPassed,
    passed,
    checks,
  };
  const receipt = { ...body, receiptSha256: sha256Canonical(body) };
  const outPath = path.join(process.cwd(), M711_PROTOCOL_V2_1.aaCalibrationReceiptRelPath);
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");
  execFileSync("rm", ["-rf", root]);

  console.log("\n=== M711 PROTOCOL v2.1 FRESH-SEED A/A CALIBRATION (N=" + checks.length + ") ===");
  console.log(
    "  v2.1 guarded falseWins=" + falseWins + "/" + checks.length +
      " (" + falseWinRatePct + "%, CP95 upper=" + clopperPearsonUpper95Pct + "%) | SHIYAN=" +
      shiyanFalseWins + "/" + shiyanChecks.length + " (" + shiyanFalseWinRatePct + "%, CP95 upper=" + shiyanClopperPearsonUpper95Pct + "%)",
  );
  console.log(
    "  raw Wilcoxon (no guard) falseWins=" + rawWilcoxonFalseWins + "/" + checks.length +
      " (" + rawWilcoxonFalseWinRatePct + "%, CP95 upper=" + rawClopperPearsonUpper95Pct + "%) | inconclusive=" + inconclusiveCount + " | passed=" + passed,
  );
  console.log("  sealed at " + outPath + " sha256=" + receipt.receiptSha256);
  if (!passed) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
