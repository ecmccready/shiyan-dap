/**
 * M716 Sealed Held-Out Runner (and --dry-run-dev pre-freeze smoke test) — CPU_LIVE.
 * Uses ONE fresh M716WithinRunCompileCache for the held-out run (billed cold misses, 0ms cache hits, 0ms on skip).
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { median } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { deriveWorkloads, searchSeedsFor } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import {
  exactWilcoxonHodgesLehmannCiV21,
  honestTotalCostBootstrapCi,
  measureM711Aa,
  measureM711InterleavedPairs,
  runM711BaselineArm,
} from "../src/lib/optimization-intelligence-plane/m711-engine";
import { ensureM711Binaries, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { m712RegimeFor } from "../src/lib/optimization-intelligence-plane/m712-archive";
import { runM716UnifiedDecision, verifyM716ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m716-decision-core";
import { loadM716VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m716-experience-store";
import { ensureM716SharedHarnessObj, M716WithinRunCompileCache } from "../src/lib/optimization-intelligence-plane/m716-levers";
import {
  M716_DEV_SEEDS_EXCLUDED,
  M716_HELDOUT_RECEIPT_REL_PATH,
  M716_HELDOUT_REPEAT_RECEIPT_REL_PATH,
  M716_HONESTY_LABELS,
  M716_PROTOCOL_REL_PATH,
  M716_PROTOCOL_V2_1,
} from "../src/lib/optimization-intelligence-plane/m716-protocol";

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;
const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const dryRunDev = args.includes("--dry-run-dev");
  const isRepeat = args.includes("--repeat");
  const seedArg = Number(args.find((a) => a.startsWith("--seed="))?.split("=")[1] ?? (dryRunDev ? "71600101" : "NaN"));
  const freezeCommitArg = args.find((a) => a.startsWith("--freeze-commit="))?.split("=")[1];

  const cal = verifyM716ReusedCalibration();
  if (!cal.passed) throw new Error("M716_CALIBRATION_FAILED");
  const exp = loadM716VerifiedExperience();

  let protocolSha256 = "DRY_RUN_DEV";
  const freezeCommitSha = freezeCommitArg ?? execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();

  if (!dryRunDev) {
    if (!Number.isInteger(seedArg) || seedArg < 71600000 || seedArg > 71699999) {
      throw new Error("M716_INVALID_HELDOUT_SEED: must be unused 716xxxxx integer");
    }
    if ((M716_DEV_SEEDS_EXCLUDED as readonly number[]).includes(seedArg)) {
      throw new Error("M716_DISALLOWED_SEED: " + seedArg);
    }
    const protoFull = path.join(process.cwd(), M716_PROTOCOL_REL_PATH);
    if (!existsSync(protoFull)) throw new Error("M716_MISSING_PROTOCOL_FREEZE: run freeze-m716-protocol.ts and commit first");
    const protoRaw = JSON.parse(readFileSync(protoFull, "utf8")) as { receiptSha256: string };
    protocolSha256 = protoRaw.receiptSha256;
    if (isRepeat) {
      const primaryPath = path.join(process.cwd(), M716_HELDOUT_RECEIPT_REL_PATH);
      if (!existsSync(primaryPath)) throw new Error("M716_MISSING_PRIMARY_HELDOUT");
      const primaryRaw = JSON.parse(readFileSync(primaryPath, "utf8")) as { seed: number; summary: { v21N100Wins: number } };
      if (primaryRaw.seed === seedArg) throw new Error("M716_REPEAT_SAME_SEED_DISALLOWED");
      if (primaryRaw.summary.v21N100Wins < 3) throw new Error("M716_REPEAT_REQUIRES_PRIMARY_GE_3_OF_4");
    }
  }

  ensureM711Binaries();
  ensureM716SharedHarnessObj();
  const host = readM711HostProfile();
  const allWs = deriveWorkloads(seedArg, "heldout").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
  const workloads = dryRunDev ? [allWs[0]!] : allWs;
  const root = "/tmp/m716-heldout-" + seedArg + (dryRunDev ? "-dryrun" : "");
  mkdirSync(root, { recursive: true });

  // ONE fresh within-run compile cache for the held-out run (ZERO cross-run cache!)
  const compileCache = new M716WithinRunCompileCache(root);

  const results = [];
  for (let wi = 0; wi < workloads.length; wi++) {
    const w = workloads[wi]!;
    const regime = m712RegimeFor(w);
    const wdir = path.join(root, w.workloadId);
    mkdirSync(wdir, { recursive: true });
    const aa = await measureM711Aa(w, path.join(wdir, "aa"), seedArg + wi * 31);
    const seeds = searchSeedsFor(seedArg, wi, 5);

    const freeByArm: {
      arm: BaselineArmId;
      search: number;
      searchSamples: number[];
      exec: number;
      execSamples: number[];
      total100: number;
      lastCand: CandidateSpec;
    }[] = [];
    for (const arm of FREE_ARMS) {
      const recs = [];
      for (const s of seeds) recs.push(await runM711BaselineArm({ arm, workload: w, budget: 1, seed: s, workDir: path.join(wdir, "free-" + arm + "-" + s) }));
      const searchSamples = recs.map((r) => r.searchCostMs);
      const execSamples = recs.map((r) => r.chosen.costMs);
      const search = median(searchSamples);
      const exec = median(execSamples);
      freeByArm.push({ arm, search, searchSamples, exec, execSamples, total100: search + 100 * exec, lastCand: recs[recs.length - 1]!.chosen.candidate });
    }
    freeByArm.sort((a, b) => a.total100 - b.total100);
    const sharedFree = freeByArm[0]!;
    const sharedFreeCi100 = honestTotalCostBootstrapCi({ searchSamples: sharedFree.searchSamples, execSamples: sharedFree.execSamples, fixedOneTimeCoreMs: 0, jobs: 100, seed: seedArg + wi * 31 + 1 });
    const sharedFreeCi1000 = honestTotalCostBootstrapCi({ searchSamples: sharedFree.searchSamples, execSamples: sharedFree.execSamples, fixedOneTimeCoreMs: 0, jobs: 1000, seed: seedArg + wi * 31 + 2 });

    const dec16 = await runM716UnifiedDecision({
      workload: w,
      bestFreeArm: sharedFree.arm,
      measuredBestFreeCoreMs: sharedFree.exec,
      bestFreeCandidate: sharedFree.lastCand,
      admittedSpecialists: exp.admittedSpecialists,
      priors: exp.bestFreeSkipPriors,
      preProbeRoutingCoreMs: exp.preProbeRoutingCoreMs,
      compileCache,
      host,
      noiseFloorPct: aa.noiseFloorPct,
      workDir: path.join(wdir, "M716"),
      searchSeeds: seeds,
      confirmSeed: seedArg + wi * 733,
      contextLabel: seedArg + ":" + w.workloadId + ":M716",
    });
    const f16 = dec16.keptFallback ? sharedFree.exec : (dec16.confirmation?.medianCandidateCoreMs ?? dec16.candidateOnlyMedianCoreMs ?? sharedFree.exec);
    const fixed16 = dec16.billedCompileCoreMs + dec16.verificationCoreMs;

    const p16Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dec16.deployedCandidate, pairs: M716_PROTOCOL_V2_1.interleavedPairs, seed: seedArg + wi * 251 + 716, workDir: path.join(wdir, "v21-M716"), tag: "m716" });
    const z16_100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p16Pairs.pairedDiffs, freeExecBlockMs: p16Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec16.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed16, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M716_PROTOCOL_V2_1.alphaOneSided });
    const z16_1000 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p16Pairs.pairedDiffs, freeExecBlockMs: p16Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec16.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed16, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M716_PROTOCOL_V2_1.alphaOneSided });
    const v1Ci100 = honestTotalCostBootstrapCi({ searchSamples: dec16.probeSearchSamplesMs, execSamples: p16Pairs.shiyanExecMs, fixedOneTimeCoreMs: fixed16, jobs: 100, seed: seedArg + wi * 251 + 161 });
    const v1Ci1000 = honestTotalCostBootstrapCi({ searchSamples: dec16.probeSearchSamplesMs, execSamples: p16Pairs.shiyanExecMs, fixedOneTimeCoreMs: fixed16, jobs: 1000, seed: seedArg + wi * 251 + 162 });

    const row = {
      workloadId: w.workloadId,
      regime,
      isGemm: w.kernelFamily === "batched_gemm",
      shape: w.m + "x" + w.n + "x" + w.k,
      aaNoiseFloorPct: r2(aa.noiseFloorPct),
      bestFreeArm: sharedFree.arm,
      sharedFreeMs: r2(sharedFree.exec),
      sharedFree100Ms: r1(sharedFree.total100),
      searchedCandidateId: dec16.searchedCandidateId,
      deployedCandidateId: dec16.deployedCandidateId,
      action: dec16.action,
      compileCacheHit: dec16.compileCacheHit,
      billedCompileMs: r1(dec16.billedCompileCoreMs),
      preProbeReason: dec16.preProbe.reason,
      paybackReason: dec16.paybackGate?.reason ?? "N/A (PRE_PROBE_SKIP)",
      probeMedianMs: r1(dec16.probeSearchMedianMs),
      confirmCostMs: r1(dec16.verificationCoreMs),
      totalOneTimeMs: r1(dec16.totalOneTimeCoreMs),
      freshShiyanMs: r2(f16),
      perJobDeltaPct: r2(((f16 - sharedFree.exec) / Math.max(1e-6, sharedFree.exec)) * 100),
      v21Z100Ms: r1(z16_100.median),
      v21Ci100: [r1(z16_100.ciLow), r1(z16_100.ciHigh)] as readonly [number, number],
      v21Guard100Ms: r1(z16_100.noiseFloorGuardMs),
      v21Win100: z16_100.v21Win && p16Pairs.allAnswerPassed && !p16Pairs.inconclusive,
      v21Z1000Ms: r1(z16_1000.median),
      v21Ci1000: [r1(z16_1000.ciLow), r1(z16_1000.ciHigh)] as readonly [number, number],
      v21Guard1000Ms: r1(z16_1000.noiseFloorGuardMs),
      v21Win1000: z16_1000.v21Win && p16Pairs.allAnswerPassed && !p16Pairs.inconclusive,
      v1Win100: v1Ci100.ciHigh < sharedFreeCi100.ciLow && p16Pairs.allAnswerPassed && !p16Pairs.inconclusive,
      v1Win1000: v1Ci1000.ciHigh < sharedFreeCi1000.ciLow && p16Pairs.allAnswerPassed && !p16Pairs.inconclusive,
      cleanPairs: p16Pairs.cleanPairs,
      inconclusive: p16Pairs.inconclusive,
      answerPassed: p16Pairs.allAnswerPassed,
    };
    results.push(row);
    console.log(
      "  " + row.workloadId + " (" + row.regime + " " + row.shape + ") free=" + row.bestFreeArm + "@" + row.sharedFreeMs +
        "ms | act=" + row.action + " comp=" + row.billedCompileMs + "ms(hit=" + row.compileCacheHit + ") cand=" + row.deployedCandidateId +
        " 1x=" + row.totalOneTimeMs + "ms pj=" + row.freshShiyanMs + "ms (" + row.perJobDeltaPct + "%) | Z100=" + row.v21Z100Ms +
        " [" + row.v21Ci100[0] + "," + row.v21Ci100[1] + "] guard=" + row.v21Guard100Ms +
        " win100=" + row.v21Win100 + " win1k=" + row.v21Win1000,
    );
  }

  const cacheStats = compileCache.stats();
  const summary = {
    workloads: results.length,
    v21N100Wins: results.filter((r) => r.v21Win100).length,
    v21N1000Wins: results.filter((r) => r.v21Win1000).length,
    gemmV21N100Wins: results.filter((r) => r.isGemm && r.v21Win100).length,
    gemmV21N1000Wins: results.filter((r) => r.isGemm && r.v21Win1000).length,
    fusedV21N100Wins: results.filter((r) => !r.isGemm && r.v21Win100).length,
    fusedV21N1000Wins: results.filter((r) => !r.isGemm && r.v21Win1000).length,
    v1N100Wins: results.filter((r) => r.v1Win100).length,
    v1N1000Wins: results.filter((r) => r.v1Win1000).length,
    worstPerJobDeltaPct: r2(Math.max(...results.map((r) => r.perJobDeltaPct))),
    meanOneTimeMs: r1(results.reduce((a, r) => a + r.totalOneTimeMs, 0) / results.length),
    totalPairedZ100Ms: r1(results.reduce((a, r) => a + r.v21Z100Ms, 0)),
    totalPairedZ1000Ms: r1(results.reduce((a, r) => a + r.v21Z1000Ms, 0)),
    inconclusive: results.filter((r) => r.inconclusive).length,
    answerPasses: results.filter((r) => r.answerPassed).length,
    withinRunCompileCache: cacheStats,
  };

  if (dryRunDev) {
    console.log("M716 DRY-RUN DEV PASSED:", JSON.stringify(summary));
    return;
  }

  const body = {
    milestone: "M716" as const,
    kind: isRepeat ? ("M716_SEALED_HELDOUT_REPEAT" as const) : ("M716_SEALED_HELDOUT_PRIMARY" as const),
    honestyLabels: M716_HONESTY_LABELS,
    executedAtUtc: new Date().toISOString(),
    seed: seedArg,
    freezeCommitSha,
    protocolSha256,
    calibrationReuse: cal,
    summary,
    results,
  };
  const receipt = { ...body, receiptSha256: sha256Canonical(body) };
  const outRel = isRepeat ? M716_HELDOUT_REPEAT_RECEIPT_REL_PATH : M716_HELDOUT_RECEIPT_REL_PATH;
  const outPath = path.join(process.cwd(), outRel);
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");
  console.log("SEALED M716 HELDOUT (" + (isRepeat ? "REPEAT" : "PRIMARY") + ") seed=" + seedArg + ": " + JSON.stringify(summary));
  console.log("  receipt=" + outRel + " sha=" + receipt.receiptSha256);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
