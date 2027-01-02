/**
 * M710 Pre-Freeze A/A Calibration for Protocol v2 (Paired-Difference Bootstrap on Z = C_free - C_Shiyan).
 * Pre-declared fresh-seed calibration: 6 fresh dev seeds (71000901..71000906) x 4 workloads x 2 arms = 48 checks.
 * Criterion: false-win rate <= 5.0% (<= 2/48), with exact Clopper-Pearson 95% upper confidence bound reported.
 * Records every prior calibration attempt (including all failed ones) in the receipt.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import type { MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { expertCandidate } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { deriveWorkloads } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import {
  honestPairedDifferenceBootstrapCiV2,
  measureM710InterleavedPairs,
} from "../src/lib/optimization-intelligence-plane/m710-engine";
import { ensureM710Binaries, m710MatrixLeverSpace, readM710HostProfile } from "../src/lib/optimization-intelligence-plane/m710-levers";
import { M710_PROTOCOL_V2 } from "../src/lib/optimization-intelligence-plane/m710-protocol";

const FRESH_AA_SEEDS = M710_PROTOCOL_V2.aaCalibrationFreshSeeds;
const PAIRS_PER_AA = 16; // 8 exact 50/50 counterbalanced (AB, BA)/(BA, AB) blocks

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

const PRIOR_CALIBRATION_ATTEMPTS = [
  {
    attempt: 1,
    seeds: [71000997, 71000998],
    method: "Unbalanced coin-flip AB/BA (m675 generatePairedOrders), pairs=8, no warmup",
    totalChecks: 16,
    falseWins: 1,
    falseWinRatePct: 6.25,
    clopperPearsonUpper95Pct: clopperPearsonUpper95(1, 16),
    passed: false,
    diagnosis: "Unbalanced AB/BA coin flips interact with post-idle C-state wakeup (+3ms on first trial in pair).",
  },
  {
    attempt: 2,
    seeds: [71000997, 71000998],
    method: "Unbalanced coin-flip AB/BA (m675 generatePairedOrders), pairs=10, 1 warmup",
    totalChecks: 16,
    falseWins: 3,
    falseWinRatePct: 18.75,
    clopperPearsonUpper95Pct: clopperPearsonUpper95(3, 16),
    passed: false,
    diagnosis: "Confirmed systematic +3ms bias on unbalanced AB/BA draws (all 3 false wins +285..+308ms).",
  },
  {
    attempt: 3,
    seeds: [71000997, 71000998],
    method: "Exact 50/50 counterbalanced (AB,BA)/(BA,AB) blocks, 6 blocks (12 pairs), waitForQuiet=false, no inconclusive gate",
    totalChecks: 16,
    falseWins: 1,
    falseWinRatePct: 6.25,
    clopperPearsonUpper95Pct: clopperPearsonUpper95(1, 16),
    passed: false,
    receiptSha256: "724a0ab944e7ac6fb60b6016df56fbae11762018b527b3c30d7f12e22a4a9201",
    diagnosis: "Bias eliminated (0/10 clean checks false-won); sole false win occurred on a 0/36 disturbed check with no inconclusive gate.",
  },
  {
    attempt: 4,
    seeds: [71000997, 71000998],
    method: "Exact 50/50 blocks, 8 blocks (16 pairs), inconclusive gate, waitForQuiet=true on seq[0] only",
    totalChecks: 16,
    falseWins: 1,
    falseWinRatePct: 6.25,
    clopperPearsonUpper95Pct: clopperPearsonUpper95(1, 16),
    passed: false,
    receiptSha256: "60f433509d8a92459ed5b154ee22a1c47b9b5613fc08e3e1c72c542d879024fd",
    diagnosis: "Asymmetric waitForQuiet on seq[0] only reintroduced C-state wakeup bias on first half of each block.",
  },
  {
    attempt: 5,
    seeds: [71000997, 71000998],
    method: "Exact 50/50 blocks, 8 blocks (16 pairs), inconclusive gate, symmetric waitForQuiet=true on both halves",
    totalChecks: 16,
    falseWins: 1,
    falseWinRatePct: 6.25,
    clopperPearsonUpper95Pct: clopperPearsonUpper95(1, 16),
    passed: false,
    receiptSha256: "ddfc791e6edc21b8f712f279b1d8869004485af541b50847e6b5d4730d7ba368",
    diagnosis: "Harness symmetric; n=16 has discrete resolution 0% or 6.25% so 1/16 is compatible with true rate <=5%. Escalated to pre-declared n=48 on 6 fresh dev seeds.",
  },
] as const;

async function main(): Promise<void> {
  ensureM710Binaries();
  const host = readM710HostProfile();
  const root = "/tmp/m710-v2-aa-cal-fresh";
  mkdirSync(root, { recursive: true });

  const checks: {
    readonly seed: number;
    readonly workloadId: string;
    readonly shape: string;
    readonly armType: "EXPERT_VS_EXPERT" | "SHIYAN_VS_SHIYAN";
    readonly candidateId: string;
    readonly cleanPairs: number;
    readonly totalAttempts: number;
    readonly inconclusive: boolean;
    readonly zMedian100Ms: number;
    readonly zCiLow100Ms: number;
    readonly zCiHigh100Ms: number;
    readonly falseWin: boolean;
    readonly answerPassed: boolean;
  }[] = [];

  for (const seed of FRESH_AA_SEEDS) {
    const workloads = deriveWorkloads(seed, "heldout").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
    for (let wi = 0; wi < workloads.length; wi++) {
      const w = workloads[wi]!;
      const shape = w.m + "x" + w.n + "x" + w.k + " b=" + w.batchCount + (w.kernelFamily === "fused_gemm_bias_relu" ? " fused" : " gemm");
      const expert = expertCandidate(w);
      const shiyan = m710MatrixLeverSpace(w, host).candidates[0]!;

      for (const [armType, cand] of [
        ["EXPERT_VS_EXPERT", expert] as const,
        ["SHIYAN_VS_SHIYAN", shiyan] as const,
      ]) {
        const res = await measureM710InterleavedPairs({
          workload: w,
          freeCandidate: cand,
          shiyanCandidate: cand,
          pairs: PAIRS_PER_AA,
          seed: seed + wi * 97 + (armType === "EXPERT_VS_EXPERT" ? 1 : 2),
          workDir: path.join(root, w.workloadId + "-" + armType),
          tag: armType.toLowerCase(),
        });
        const ci = honestPairedDifferenceBootstrapCiV2({
          pairedDiffs: res.pairedDiffs,
          freeSearchSamples: [0],
          shiyanSearchSamples: [0],
          fixedShiyanOneTimeCoreMs: 0,
          jobs: 100,
          seed: seed + wi * 131 + (armType === "EXPERT_VS_EXPERT" ? 3 : 4),
        });
        const falseWin = !res.inconclusive && ci.v2Win && res.allAnswerPassed;
        checks.push({
          seed,
          workloadId: w.workloadId,
          shape,
          armType,
          candidateId: cand.candidateId,
          cleanPairs: res.cleanPairs,
          totalAttempts: res.totalAttempts,
          inconclusive: res.inconclusive,
          zMedian100Ms: Math.round(ci.median * 10) / 10,
          zCiLow100Ms: Math.round(ci.ciLow * 10) / 10,
          zCiHigh100Ms: Math.round(ci.ciHigh * 10) / 10,
          falseWin,
          answerPassed: res.allAnswerPassed,
        });
        console.log(
          "  " + w.workloadId.padEnd(26) + " " + armType.padEnd(17) +
            " blocks=" + res.cleanPairs + "/" + res.pairedDiffs.length +
            (res.inconclusive ? " INC" : "") +
            " Z100=" + ci.median.toFixed(1) + "ms [" + ci.ciLow.toFixed(1) + ", " + ci.ciHigh.toFixed(1) + "]" +
            " falseWin=" + falseWin,
        );
      }
    }
  }

  const falseWins = checks.filter((c) => c.falseWin).length;
  const inconclusiveCount = checks.filter((c) => c.inconclusive).length;
  const falseWinRatePct = Math.round((falseWins / checks.length) * 10000) / 100;
  const clopperPearsonUpper95Pct = clopperPearsonUpper95(falseWins, checks.length);
  const allAnswerPassed = checks.every((c) => c.answerPassed);
  const passed =
    allAnswerPassed &&
    checks.length >= M710_PROTOCOL_V2.aaCalibrationMinChecks &&
    inconclusiveCount === 0 &&
    falseWinRatePct <= M710_PROTOCOL_V2.aaCalibrationMaxFalseWinRatePct;

  const body = {
    milestone: "M710",
    protocolVersion: "v2",
    evidenceLabel: "CPU_LIVE",
    generatedAtUtc: new Date().toISOString(),
    devSeeds: FRESH_AA_SEEDS,
    pairsPerAaCheck: PAIRS_PER_AA,
    balancedBlocksPerCheck: PAIRS_PER_AA / 2,
    totalChecks: checks.length,
    falseWins,
    inconclusiveCount,
    falseWinRatePct,
    clopperPearsonUpper95Pct,
    maxAllowedFalseWinRatePct: M710_PROTOCOL_V2.aaCalibrationMaxFalseWinRatePct,
    allAnswerPassed,
    passed,
    priorCalibrationAttempts: PRIOR_CALIBRATION_ATTEMPTS,
    checks,
  };
  const receipt = { ...body, receiptSha256: sha256Canonical(body) };
  const outPath = path.join(process.cwd(), M710_PROTOCOL_V2.aaCalibrationReceiptRelPath);
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");
  execFileSync("rm", ["-rf", root]);

  console.log("\n=== M710 PROTOCOL v2 FRESH-SEED A/A CALIBRATION (N=" + checks.length + ") ===");
  console.log(
    "  falseWins=" + falseWins + "/" + checks.length +
      " (" + falseWinRatePct + "%, Clopper-Pearson 95% upper=" + clopperPearsonUpper95Pct + "%, bound <= " +
      M710_PROTOCOL_V2.aaCalibrationMaxFalseWinRatePct + "%) | inconclusive=" + inconclusiveCount + " | passed=" + passed,
  );
  console.log("  sealed at " + outPath + " sha256=" + receipt.receiptSha256);
  if (!passed) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
