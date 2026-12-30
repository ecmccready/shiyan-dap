/**
 * Live controls on real matrix-kernel and LLM trial paths.
 * Interleaved A/B, monotonic high-resolution clock. Idle machine only.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { directionalControl } from "../src/lib/optimization-intelligence-plane/m691-controls";
import {
  ensureMatrixBinary,
  llamaCliPath,
  llamaModelPath,
} from "../src/lib/optimization-intelligence-plane/m687-runtime";
import type { LlmWorkload, MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";

function nowMs(): number {
  return Number(process.hrtime.bigint()) / 1e6;
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

function gapPct(candidate: number, baseline: number): number {
  return ((baseline - candidate) / baseline) * 100;
}

function runMatrix(workload: MatrixWorkload, repeats: number, out: string): number {
  const bin = ensureMatrixBinary();
  const t0 = nowMs();
  const r = spawnSync(
    bin,
    ["naive", workload.kernelFamily, String(workload.m), String(workload.n), String(workload.k), String(workload.batchCount), String(workload.inputSeed), String(repeats), out],
    { encoding: "utf8" },
  );
  const ms = nowMs() - t0;
  if (r.status !== 0) throw new Error(`matrix control failed: ${r.stderr}`);
  return ms;
}

function runLlm(workload: LlmWorkload, threads: number, maxTokens: number, out: string): { ms: number; text: string } {
  const t0 = nowMs();
  const r = spawnSync(
    "python3",
    [
      "hw/m686-intelligence-plane/llm_trial.py",
      "--cli", llamaCliPath(),
      "--model", llamaModelPath(workload.modelId),
      "--prompt", workload.prompt,
      "--max-tokens", String(maxTokens),
      "--threads", String(threads),
      "--batch", "256",
      "--ubatch", "128",
      "--kv", "f16",
      "--mmap", "1",
      "--flash-attn", "auto",
      "--out", out,
    ],
    { encoding: "utf8" },
  );
  const ms = nowMs() - t0;
  if (r.status !== 0) throw new Error(`llm control failed: ${r.stderr}`);
  return { ms, text: r.stdout };
}

function interleaved(pairs: number, left: () => number, right: () => number): { left: number[]; right: number[] } {
  const L: number[] = [];
  const R: number[] = [];
  for (let i = 0; i < pairs; i++) {
    if (i % 2 === 0) {
      L.push(left());
      R.push(right());
    } else {
      R.push(right());
      L.push(left());
    }
  }
  return { left: L, right: R };
}

function verdict(candidate: number, baseline: number, answerPassed = true) {
  return directionalControl({ candidateAnswerPassed: answerPassed, candidateCost: candidate, baselineCost: baseline, minWinPct: 3 });
}

function main(): void {
  const dir = "/tmp/m691-v2-controls";
  mkdirSync(dir, { recursive: true });

  const matrix: MatrixWorkload = {
    family: "small_matrix_kernel",
    workloadId: "control-gemm",
    kernelFamily: "batched_gemm",
    m: 18,
    n: 18,
    k: 18,
    batchCount: 4000,
    inputSeed: 19,
  };
  const llm: LlmWorkload = {
    family: "cpu_llm_inference",
    workloadId: "control-llm",
    modelId: "smol135-q4",
    trafficPattern: "short_qa",
    prompt: "Record: Flight Control 17 departs Gate C14 at 09:20.\nQuestion: Where does Flight Control 17 depart from? Answer in one short sentence.",
    maxTokens: 48,
    requiredSubstrings: ["gate c14"],
  };

  runMatrix(matrix, 20, path.join(dir, "warm.bin"));
  runLlm(llm, 4, 48, path.join(dir, "warm-llm.json"));

  const matrixIdentical = interleaved(
    8,
    () => runMatrix(matrix, 40, path.join(dir, "id-a.bin")),
    () => runMatrix(matrix, 40, path.join(dir, "id-b.bin")),
  );
  const matrixObvious = interleaved(
    8,
    () => runMatrix(matrix, 12, path.join(dir, "ob-fast.bin")),
    () => runMatrix(matrix, 48, path.join(dir, "ob-slow.bin")),
  );
  const matrixClose = interleaved(
    10,
    () => runMatrix(matrix, 80, path.join(dir, "cl-fast.bin")),
    () => runMatrix(matrix, 84, path.join(dir, "cl-slow.bin")),
  );

  const llmIdentical = interleaved(
    6,
    () => runLlm(llm, 4, 48, path.join(dir, "llm-id-a.json")).ms,
    () => runLlm(llm, 4, 48, path.join(dir, "llm-id-b.json")).ms,
  );
  const llmObvious = interleaved(
    6,
    () => runLlm(llm, 4, 48, path.join(dir, "llm-fast.json")).ms,
    () => runLlm(llm, 1, 48, path.join(dir, "llm-slow.json")).ms,
  );
  // Close LLM gap: same path, 64 vs 66 generated tokens. Load is shared; the extra tokens are a small known work increase.
  const llmClose = interleaved(
    6,
    () => runLlm(llm, 4, 64, path.join(dir, "llm-cl-fast.json")).ms,
    () => runLlm(llm, 4, 68, path.join(dir, "llm-cl-slow.json")).ms,
  );

  const mIdA = median(matrixIdentical.left);
  const mIdB = median(matrixIdentical.right);
  const mObF = median(matrixObvious.left);
  const mObS = median(matrixObvious.right);
  const mClF = median(matrixClose.left);
  const mClS = median(matrixClose.right);
  const lIdA = median(llmIdentical.left);
  const lIdB = median(llmIdentical.right);
  const lObF = median(llmObvious.left);
  const lObS = median(llmObvious.right);
  const lClF = median(llmClose.left);
  const lClS = median(llmClose.right);

  const oracle = spawnSync("python3", [
    "hw/m686-intelligence-plane/oracle.py", "--family", matrix.kernelFamily,
    "--m", String(matrix.m), "--n", String(matrix.n), "--k", String(matrix.k),
    "--batch", String(matrix.batchCount), "--seed", String(matrix.inputSeed),
    "--out", path.join(dir, "ob-fast.bin"),
  ], { encoding: "utf8" });
  writeFileSync(path.join(dir, "bad.bin"), Buffer.alloc(matrix.batchCount * matrix.m * matrix.n * 8));
  const badOracle = spawnSync("python3", [
    "hw/m686-intelligence-plane/oracle.py", "--family", matrix.kernelFamily,
    "--m", String(matrix.m), "--n", String(matrix.n), "--k", String(matrix.k),
    "--batch", String(matrix.batchCount), "--seed", String(matrix.inputSeed),
    "--out", path.join(dir, "bad.bin"),
  ], { encoding: "utf8" });
  const llmAnswer = runLlm(llm, 4, 48, path.join(dir, "llm-answer.json"));
  const llmAnswerOk = llm.requiredSubstrings.every((s) => llmAnswer.text.toLowerCase().includes(s));

  const report = {
    clock: "process.hrtime.bigint",
    interleaved: true,
    synthetic: {
      win: verdict(80, 100),
      loss: verdict(120, 100),
      nearMissBelowBar: verdict(98, 100),
      wrong: verdict(50, 100, false),
    },
    matrix: {
      identicalMedianMs: [mIdA, mIdB],
      identicalGapPct: gapPct(mIdA, mIdB),
      identicalVerdict: verdict(mIdA, mIdB),
      obviousMedianMs: [mObF, mObS],
      obviousGapPct: gapPct(mObF, mObS),
      obviousWin: verdict(mObF, mObS),
      obviousLoss: verdict(mObS, mObF),
      closeMedianMs: [mClF, mClS],
      closeGapPct: gapPct(mClF, mClS),
      closeVerdict: verdict(mClF, mClS),
    },
    llm: {
      identicalMedianMs: [lIdA, lIdB],
      identicalGapPct: gapPct(lIdA, lIdB),
      identicalVerdict: verdict(lIdA, lIdB),
      obviousMedianMs: [lObF, lObS],
      obviousGapPct: gapPct(lObF, lObS),
      obviousWin: verdict(lObF, lObS),
      obviousLoss: verdict(lObS, lObF),
      closeMedianMs: [lClF, lClS],
      closeGapPct: gapPct(lClF, lClS),
      closeVerdict: verdict(lClF, lClS),
      answerPassed: llmAnswerOk,
    },
    oraclePassed: oracle.status === 0,
    wrongAnswerRejected: badOracle.status !== 0,
  };
  writeFileSync(path.join(dir, "controls-report.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report, null, 2));

  const identicalOk = report.matrix.identicalVerdict === "NO_WIN" && report.llm.identicalVerdict === "NO_WIN";
  const obviousOk =
    report.matrix.obviousWin === "WIN" && report.matrix.obviousLoss === "LOSS" &&
    report.llm.obviousWin === "WIN" && report.llm.obviousLoss === "LOSS";
  const closeOk =
    ((report.matrix.closeGapPct >= 3 && report.matrix.closeVerdict === "WIN") ||
      (report.matrix.closeGapPct > -3 && report.matrix.closeGapPct < 3 && report.matrix.closeVerdict === "NO_WIN")) &&
    ((report.llm.closeGapPct >= 3 && report.llm.closeVerdict === "WIN") ||
      (report.llm.closeGapPct > -3 && report.llm.closeGapPct < 3 && report.llm.closeVerdict === "NO_WIN") ||
      (report.llm.closeGapPct <= -3 && report.llm.closeVerdict === "LOSS"));
  const ok =
    report.synthetic.win === "WIN" &&
    report.synthetic.loss === "LOSS" &&
    report.synthetic.nearMissBelowBar === "NO_WIN" &&
    report.synthetic.wrong === "REJECT_WRONG_ANSWER" &&
    identicalOk &&
    obviousOk &&
    closeOk &&
    report.oraclePassed &&
    report.wrongAnswerRejected &&
    llmAnswerOk;
  if (!ok) process.exit(1);
}

main();
