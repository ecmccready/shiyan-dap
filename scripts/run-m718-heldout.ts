/**
 * M718 Sealed Held-Out Runner (CPU_LIVE) — ONE CODE PATH with compare-m718-dev.ts.
 *  - Requires frozen m718-protocol.json committed BEFORE drawing any held-out seed (unless --dry-run-dev).
 *  - Rejects any disallowed/prior/Part-A/training/dev seed (and on --repeat rejects the primary held-out seed).
 *  - Computes BOTH:
 *     (1) Primary pre-registered billing: amortizedBuildMs (buildMs / 100) + live loadVerifyMs + probe + confirm.
 *     (2) Full-build-cost sensitivity: 100% of class buildMs charged to each held-out workload (zero amortization).
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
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
import { runM718UnifiedDecision, verifyM718ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m718-decision-core";
import { loadM718VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m718-experience-store";
import {
  M718_DEV_SEEDS_EXCLUDED,
  M718_HELDOUT_RECEIPT_REL_PATH,
  M718_HELDOUT_REPEAT_RECEIPT_REL_PATH,
  M718_HONESTY_LABELS,
  M718_PREBUILT_BILLING,
  M718_PROTOCOL_REL_PATH,
  M718_PROTOCOL_V2_1,
} from "../src/lib/optimization-intelligence-plane/m718-protocol";

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const dryRunDev = args.includes("--dry-run-dev");
  const isRepeat = args.includes("--repeat");
  const seedIdx = args.indexOf("--seed");
  const seedArg = seedIdx >= 0 ? Number(args[seedIdx + 1]) : dryRunDev ? 71800101 : NaN;
  const noteIdx = args.indexOf("--interrupted-rerun-note");
  const interruptedRerunNote = noteIdx >= 0 ? String(args[noteIdx + 1] ?? "") : undefined;

  assert.ok(Number.isInteger(seedArg) && seedArg >= 71800000 && seedArg <= 71899999, "Expected 718xxxxx --seed, got " + seedArg);
  if (!dryRunDev) {
    assert.ok(!(M718_DEV_SEEDS_EXCLUDED as readonly number[]).includes(seedArg), "Seed " + seedArg + " is excluded!");
  }

  const cal = verifyM718ReusedCalibration();
  assert.equal(cal.passed, true, "Calibration reuse failed");
  const exp = loadM718VerifiedExperience();
  ensureM711Binaries();
  const host = readM711HostProfile();

  let freezeCommitSha = "DRY_RUN_DEV";
  let protocolSha256 = "DRY_RUN_DEV";
  if (!dryRunDev) {
    const protoPath = path.join(process.cwd(), M718_PROTOCOL_REL_PATH);
    assert.ok(existsSync(protoPath), "Must freeze & commit protocol before drawing held-out seed");
    const proto = JSON.parse(readFileSync(protoPath, "utf8")) as { receiptSha256: string; [k: string]: unknown };
    const { receiptSha256, ...pBody } = proto;
    assert.equal(sha256Canonical(pBody), receiptSha256, "Frozen protocol SHA-256 mismatch");
    protocolSha256 = receiptSha256;
    freezeCommitSha = execSync("git log -n 1 --format=%H -- " + M718_PROTOCOL_REL_PATH, { encoding: "utf8" }).trim();
    assert.ok(freezeCommitSha.length === 40, "Frozen protocol must be committed in git before running held-out");

    if (isRepeat) {
      const primPath = path.join(process.cwd(), M718_HELDOUT_RECEIPT_REL_PATH);
      assert.ok(existsSync(primPath), "Primary held-out receipt must be sealed before repeat");
      const prim = JSON.parse(readFileSync(primPath, "utf8")) as { seed: number; summary: { v21N100Wins: number } };
      assert.notEqual(prim.seed, seedArg, "Repeat seed must differ from primary held-out seed");
      assert.ok(prim.summary.v21N100Wins >= 3, "Repeat requires primary >= 3/4 v2.1 N=100 wins");
    }
  }

  const allWs = deriveWorkloads(seedArg, dryRunDev ? "train" : "heldout").filter(
    (w): w is MatrixWorkload => w.family === "small_matrix_kernel",
  );
  const ws = dryRunDev ? allWs.slice(0, 2) : allWs;
  const runDir = "/tmp/m718-heldout-" + seedArg + (dryRunDev ? "-dry" : isRepeat ? "-repeat" : "");
  mkdirSync(runDir, { recursive: true });

  const results = [];
  for (let wi = 0; wi < ws.length; wi++) {
    const w = ws[wi]!;
    const wdir = path.join(runDir, w.workloadId);
    mkdirSync(wdir, { recursive: true });
    const regime = m712RegimeFor(w);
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
      for (const s of seeds) {
        recs.push(await runM711BaselineArm({ arm, workload: w, budget: 1, seed: s, workDir: path.join(wdir, "free-" + arm + "-" + s) }));
      }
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

    const dec18 = await runM718UnifiedDecision({
      workload: w,
      bestFreeArm: sharedFree.arm,
      measuredBestFreeCoreMs: sharedFree.exec,
      bestFreeCandidate: sharedFree.lastCand,
      prebuiltManifest: exp.prebuiltManifest,
      priors: exp.bestFreeSkipPriors,
      preProbeRoutingCoreMs: exp.preProbeRoutingCoreMs,
      host,
      noiseFloorPct: aa.noiseFloorPct,
      workDir: path.join(wdir, "M718"),
      searchSeeds: seeds,
      confirmSeed: seedArg + wi * 751,
      contextLabel: seedArg + ":" + w.workloadId + ":M718",
    });

    const f18 = dec18.keptFallback ? sharedFree.exec : (dec18.confirmation?.medianCandidateCoreMs ?? dec18.candidateOnlyMedianCoreMs ?? sharedFree.exec);
    const fixed18 = dec18.billedArtifactCoreMs + dec18.verificationCoreMs;
    const fixed18FullBuild = dec18.fullUnamortizedBuildMs + dec18.billedLoadVerifyMs + dec18.verificationCoreMs;

    const p18Pairs = await measureM711InterleavedPairs({
      workload: w,
      freeCandidate: sharedFree.lastCand,
      shiyanCandidate: dec18.deployedCandidate,
      pairs: M718_PROTOCOL_V2_1.interleavedPairs,
      seed: seedArg + wi * 263 + 718,
      workDir: path.join(wdir, "v21-M718"),
      tag: "m718",
    });

    const z18_100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p18Pairs.pairedDiffs, freeExecBlockMs: p18Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec18.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed18, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M718_PROTOCOL_V2_1.alphaOneSided });
    const z18_1000 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p18Pairs.pairedDiffs, freeExecBlockMs: p18Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec18.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed18, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M718_PROTOCOL_V2_1.alphaOneSided });
    const v1Ci100 = honestTotalCostBootstrapCi({ searchSamples: dec18.probeSearchSamplesMs, execSamples: p18Pairs.shiyanExecMs, fixedOneTimeCoreMs: fixed18, jobs: 100, seed: seedArg + wi * 263 + 181 });
    const v1Ci1000 = honestTotalCostBootstrapCi({ searchSamples: dec18.probeSearchSamplesMs, execSamples: p18Pairs.shiyanExecMs, fixedOneTimeCoreMs: fixed18, jobs: 1000, seed: seedArg + wi * 263 + 182 });

    const z18Full_100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p18Pairs.pairedDiffs, freeExecBlockMs: p18Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec18.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed18FullBuild, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M718_PROTOCOL_V2_1.alphaOneSided });
    const z18Full_1000 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p18Pairs.pairedDiffs, freeExecBlockMs: p18Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec18.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed18FullBuild, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M718_PROTOCOL_V2_1.alphaOneSided });

    const row = {
      workloadId: w.workloadId,
      regime,
      isGemm: w.kernelFamily === "batched_gemm",
      shape: w.m + "x" + w.n + "x" + w.k,
      aaNoiseFloorPct: r2(aa.noiseFloorPct),
      bestFreeArm: sharedFree.arm,
      sharedFreeMs: r2(sharedFree.exec),
      sharedFree100Ms: r1(sharedFree.total100),
      searchedCandidateId: dec18.searchedCandidateId,
      deployedCandidateId: dec18.deployedCandidateId,
      action: dec18.action,
      billedAmortizedBuildMs: r3(dec18.billedAmortizedBuildMs),
      billedLoadVerifyMs: r3(dec18.billedLoadVerifyMs),
      billedArtifactCoreMs: r3(dec18.billedArtifactCoreMs),
      fullUnamortizedBuildMs: r3(dec18.fullUnamortizedBuildMs),
      preProbeReason: dec18.preProbe.reason,
      gemmProbeGateReason: dec18.gemmProbeGate.reason,
      paybackReason: dec18.paybackGate?.reason ?? "N/A (" + dec18.action + ")",
      probeMedianMs: r1(dec18.probeSearchMedianMs),
      confirmCostMs: r1(dec18.verificationCoreMs),
      totalOneTimeMs: r1(dec18.totalOneTimeCoreMs),
      freshShiyanMs: r2(f18),
      perJobDeltaPct: r2(((f18 - sharedFree.exec) / Math.max(1e-6, sharedFree.exec)) * 100),
      v21Z100Ms: r1(z18_100.median),
      v21Ci100: [r1(z18_100.ciLow), r1(z18_100.ciHigh)] as readonly [number, number],
      v21Guard100Ms: r1(z18_100.noiseFloorGuardMs),
      v21Win100: z18_100.v21Win && p18Pairs.allAnswerPassed && !p18Pairs.inconclusive,
      v21Z1000Ms: r1(z18_1000.median),
      v21Ci1000: [r1(z18_1000.ciLow), r1(z18_1000.ciHigh)] as readonly [number, number],
      v21Guard1000Ms: r1(z18_1000.noiseFloorGuardMs),
      v21Win1000: z18_1000.v21Win && p18Pairs.allAnswerPassed && !p18Pairs.inconclusive,
      v1Win100: v1Ci100.ciHigh < sharedFreeCi100.ciLow && p18Pairs.allAnswerPassed && !p18Pairs.inconclusive,
      v1Win1000: v1Ci1000.ciHigh < sharedFreeCi1000.ciLow && p18Pairs.allAnswerPassed && !p18Pairs.inconclusive,
      fullBuildSensitivity: {
        fixedOneTimeCoreMs: r1(fixed18FullBuild),
        totalOneTimeMs: r1(dec18.probeSearchMedianMs + fixed18FullBuild),
        v21Z100Ms: r1(z18Full_100.median),
        v21Ci100: [r1(z18Full_100.ciLow), r1(z18Full_100.ciHigh)] as readonly [number, number],
        v21Guard100Ms: r1(z18Full_100.noiseFloorGuardMs),
        v21Win100: z18Full_100.v21Win && p18Pairs.allAnswerPassed && !p18Pairs.inconclusive,
        v21Z1000Ms: r1(z18Full_1000.median),
        v21Ci1000: [r1(z18Full_1000.ciLow), r1(z18Full_1000.ciHigh)] as readonly [number, number],
        v21Win1000: z18Full_1000.v21Win && p18Pairs.allAnswerPassed && !p18Pairs.inconclusive,
      },
      cleanPairs: p18Pairs.cleanPairs,
      inconclusive: p18Pairs.inconclusive,
      answerPassed: p18Pairs.allAnswerPassed,
    };
    results.push(row);
    console.log(
      "  " + row.workloadId + " (" + row.regime + " " + row.shape + ") free=" + row.bestFreeArm + "@" + row.sharedFreeMs +
        "ms | act=" + row.action + " 1x=" + row.totalOneTimeMs + "ms pj=" + row.freshShiyanMs + "ms (" + row.perJobDeltaPct + "%) | " +
        "PRIMARY Z100=" + row.v21Z100Ms + " [" + row.v21Ci100[0] + "," + row.v21Ci100[1] + "] g=" + row.v21Guard100Ms + " win=" + row.v21Win100 +
        " | FULL_BUILD Z100=" + row.fullBuildSensitivity.v21Z100Ms + " [" + row.fullBuildSensitivity.v21Ci100[0] + "," + row.fullBuildSensitivity.v21Ci100[1] + "] win=" + row.fullBuildSensitivity.v21Win100,
    );
  }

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
    meanLoadVerifyMs: r3(results.reduce((a, r) => a + r.billedLoadVerifyMs, 0) / results.length),
    totalPairedZ100Ms: r1(results.reduce((a, r) => a + r.v21Z100Ms, 0)),
    totalPairedZ1000Ms: r1(results.reduce((a, r) => a + r.v21Z1000Ms, 0)),
    inconclusive: results.filter((r) => r.inconclusive).length,
    answerPasses: results.filter((r) => r.answerPassed).length,
    fullBuildSensitivity: {
      v21N100Wins: results.filter((r) => r.fullBuildSensitivity.v21Win100).length,
      v21N1000Wins: results.filter((r) => r.fullBuildSensitivity.v21Win1000).length,
      gemmV21N100Wins: results.filter((r) => r.isGemm && r.fullBuildSensitivity.v21Win100).length,
      fusedV21N100Wins: results.filter((r) => !r.isGemm && r.fullBuildSensitivity.v21Win100).length,
      totalPairedZ100Ms: r1(results.reduce((a, r) => a + r.fullBuildSensitivity.v21Z100Ms, 0)),
      totalPairedZ1000Ms: r1(results.reduce((a, r) => a + r.fullBuildSensitivity.v21Z1000Ms, 0)),
    },
  };

  if (dryRunDev) {
    console.log("M718 DRY-RUN DEV PASSED:", JSON.stringify(summary));
    return;
  }

  const body = {
    milestone: "M718" as const,
    kind: isRepeat ? ("M718_SEALED_HELDOUT_REPEAT" as const) : ("M718_SEALED_HELDOUT_PRIMARY" as const),
    honestyLabels: M718_HONESTY_LABELS,
    executedAtUtc: new Date().toISOString(),
    seed: seedArg,
    freezeCommitSha,
    protocolSha256,
    prebuiltBilling: M718_PREBUILT_BILLING,
    prebuiltManifest: exp.prebuiltManifest,
    calibrationReuse: cal,
    ...(interruptedRerunNote ? { interruptedRerunNote } : {}),
    summary,
    results,
  };
  const receipt = { ...body, receiptSha256: sha256Canonical(body) };
  const outRel = isRepeat ? M718_HELDOUT_REPEAT_RECEIPT_REL_PATH : M718_HELDOUT_RECEIPT_REL_PATH;
  const outPath = path.join(process.cwd(), outRel);
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");
  console.log("SEALED M718 HELDOUT (" + (isRepeat ? "REPEAT" : "PRIMARY") + ") seed=" + seedArg + ": " + JSON.stringify(summary));
  console.log("  receipt=" + outRel + " sha=" + receipt.receiptSha256);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
