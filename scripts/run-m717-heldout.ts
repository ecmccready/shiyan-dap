/**
 * M717 Sealed Held-Out Runner (CPU_LIVE) — ONE CODE PATH with compare-m717-dev.ts.
 *  - Requires frozen m717-protocol.json committed BEFORE drawing any held-out seed (unless --dry-run-dev).
 *  - Rejects any disallowed/prior/training/dev seed (and on --repeat rejects the primary held-out seed).
 *  - Computes BOTH:
 *     (1) Primary pre-registered billing: amortizedBuildMs (buildMs / 100) + live loadVerifyMs + probe + confirm.
 *     (2) Full-build-cost sensitivity: 100% of class buildMs charged to each held-out workload (zero amortization).
 *  - Primary verdict uses the pre-registered billing rule.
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
import { runM717UnifiedDecision, verifyM717ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m717-decision-core";
import { loadM717VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m717-experience-store";
import {
  M717_DEV_SEEDS_EXCLUDED,
  M717_HELDOUT_RECEIPT_REL_PATH,
  M717_HELDOUT_REPEAT_RECEIPT_REL_PATH,
  M717_HONESTY_LABELS,
  M717_PREBUILT_BILLING,
  M717_PROTOCOL_REL_PATH,
  M717_PROTOCOL_V2_1,
} from "../src/lib/optimization-intelligence-plane/m717-protocol";

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const dryRunDev = args.includes("--dry-run-dev");
  const isRepeat = args.includes("--repeat");
  const seedIdx = args.indexOf("--seed");
  const seedArg = seedIdx >= 0 ? Number(args[seedIdx + 1]) : dryRunDev ? 71700101 : NaN;
  const noteIdx = args.indexOf("--interrupted-rerun-note");
  const interruptedRerunNote = noteIdx >= 0 ? String(args[noteIdx + 1] ?? "") : undefined;

  assert.ok(Number.isInteger(seedArg) && seedArg >= 71700000 && seedArg <= 71799999, "Expected 717xxxxx --seed, got " + seedArg);
  if (!dryRunDev) {
    assert.ok(!(M717_DEV_SEEDS_EXCLUDED as readonly number[]).includes(seedArg), "Seed " + seedArg + " is excluded!");
  }

  const cal = verifyM717ReusedCalibration();
  assert.equal(cal.passed, true, "Calibration reuse failed");
  const exp = loadM717VerifiedExperience();
  ensureM711Binaries();
  const host = readM711HostProfile();

  let freezeCommitSha = "DRY_RUN_DEV";
  let protocolSha256 = "DRY_RUN_DEV";
  if (!dryRunDev) {
    const protoPath = path.join(process.cwd(), M717_PROTOCOL_REL_PATH);
    assert.ok(existsSync(protoPath), "Must freeze & commit protocol before drawing held-out seed");
    const proto = JSON.parse(readFileSync(protoPath, "utf8")) as { receiptSha256: string; [k: string]: unknown };
    const { receiptSha256, ...pBody } = proto;
    assert.equal(sha256Canonical(pBody), receiptSha256, "Frozen protocol SHA-256 mismatch");
    protocolSha256 = receiptSha256;
    freezeCommitSha = execSync("git rev-parse HEAD", { encoding: "utf8" }).trim();

    if (isRepeat) {
      const primPath = path.join(process.cwd(), M717_HELDOUT_RECEIPT_REL_PATH);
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
  const runDir = "/tmp/m717-heldout-" + seedArg + (dryRunDev ? "-dry" : isRepeat ? "-repeat" : "");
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
    const dec17 = await runM717UnifiedDecision({
      workload: w,
      bestFreeArm: sharedFree.arm,
      measuredBestFreeCoreMs: sharedFree.exec,
      bestFreeCandidate: sharedFree.lastCand,
      prebuiltManifest: exp.prebuiltManifest,
      priors: exp.bestFreeSkipPriors,
      preProbeRoutingCoreMs: exp.preProbeRoutingCoreMs,
      host,
      noiseFloorPct: aa.noiseFloorPct,
      workDir: path.join(wdir, "M717"),
      searchSeeds: seeds,
      confirmSeed: seedArg + wi * 743,
      contextLabel: seedArg + ":" + w.workloadId + ":M717",
    });

    const f17 = dec17.keptFallback ? sharedFree.exec : (dec17.confirmation?.medianCandidateCoreMs ?? dec17.candidateOnlyMedianCoreMs ?? sharedFree.exec);
    const fixed17 = dec17.billedArtifactCoreMs + dec17.verificationCoreMs;
    const fixed17FullBuild = dec17.fullUnamortizedBuildMs + dec17.billedLoadVerifyMs + dec17.verificationCoreMs;

    const p17Pairs = await measureM711InterleavedPairs({
      workload: w,
      freeCandidate: sharedFree.lastCand,
      shiyanCandidate: dec17.deployedCandidate,
      pairs: M717_PROTOCOL_V2_1.interleavedPairs,
      seed: seedArg + wi * 257 + 717,
      workDir: path.join(wdir, "v21-M717"),
      tag: "m717",
    });

    // Primary pre-registered billing v2.1
    const z17_100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p17Pairs.pairedDiffs, freeExecBlockMs: p17Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec17.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed17, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M717_PROTOCOL_V2_1.alphaOneSided });
    const z17_1000 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p17Pairs.pairedDiffs, freeExecBlockMs: p17Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec17.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed17, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M717_PROTOCOL_V2_1.alphaOneSided });
    const v1Ci100 = honestTotalCostBootstrapCi({ searchSamples: dec17.probeSearchSamplesMs, execSamples: p17Pairs.shiyanExecMs, fixedOneTimeCoreMs: fixed17, jobs: 100, seed: seedArg + wi * 257 + 171 });
    const v1Ci1000 = honestTotalCostBootstrapCi({ searchSamples: dec17.probeSearchSamplesMs, execSamples: p17Pairs.shiyanExecMs, fixedOneTimeCoreMs: fixed17, jobs: 1000, seed: seedArg + wi * 257 + 172 });

    // Full-build-cost sensitivity (100% of class buildMs charged to this workload, ZERO amortization)
    const z17Full_100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p17Pairs.pairedDiffs, freeExecBlockMs: p17Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec17.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed17FullBuild, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M717_PROTOCOL_V2_1.alphaOneSided });
    const z17Full_1000 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p17Pairs.pairedDiffs, freeExecBlockMs: p17Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec17.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed17FullBuild, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M717_PROTOCOL_V2_1.alphaOneSided });

    const row = {
      workloadId: w.workloadId,
      regime,
      isGemm: w.kernelFamily === "batched_gemm",
      shape: w.m + "x" + w.n + "x" + w.k,
      aaNoiseFloorPct: r2(aa.noiseFloorPct),
      bestFreeArm: sharedFree.arm,
      sharedFreeMs: r2(sharedFree.exec),
      sharedFree100Ms: r1(sharedFree.total100),
      searchedCandidateId: dec17.searchedCandidateId,
      deployedCandidateId: dec17.deployedCandidateId,
      action: dec17.action,
      billedAmortizedBuildMs: r3(dec17.billedAmortizedBuildMs),
      billedLoadVerifyMs: r3(dec17.billedLoadVerifyMs),
      billedArtifactCoreMs: r3(dec17.billedArtifactCoreMs),
      fullUnamortizedBuildMs: r3(dec17.fullUnamortizedBuildMs),
      preProbeReason: dec17.preProbe.reason,
      gemmProbeGateReason: dec17.gemmProbeGate.reason,
      paybackReason: dec17.paybackGate?.reason ?? "N/A (" + dec17.action + ")",
      probeMedianMs: r1(dec17.probeSearchMedianMs),
      confirmCostMs: r1(dec17.verificationCoreMs),
      totalOneTimeMs: r1(dec17.totalOneTimeCoreMs),
      freshShiyanMs: r2(f17),
      perJobDeltaPct: r2(((f17 - sharedFree.exec) / Math.max(1e-6, sharedFree.exec)) * 100),
      v21Z100Ms: r1(z17_100.median),
      v21Ci100: [r1(z17_100.ciLow), r1(z17_100.ciHigh)] as readonly [number, number],
      v21Guard100Ms: r1(z17_100.noiseFloorGuardMs),
      v21Win100: z17_100.v21Win && p17Pairs.allAnswerPassed && !p17Pairs.inconclusive,
      v21Z1000Ms: r1(z17_1000.median),
      v21Ci1000: [r1(z17_1000.ciLow), r1(z17_1000.ciHigh)] as readonly [number, number],
      v21Guard1000Ms: r1(z17_1000.noiseFloorGuardMs),
      v21Win1000: z17_1000.v21Win && p17Pairs.allAnswerPassed && !p17Pairs.inconclusive,
      v1Win100: v1Ci100.ciHigh < sharedFreeCi100.ciLow && p17Pairs.allAnswerPassed && !p17Pairs.inconclusive,
      v1Win1000: v1Ci1000.ciHigh < sharedFreeCi1000.ciLow && p17Pairs.allAnswerPassed && !p17Pairs.inconclusive,
      fullBuildSensitivity: {
        fixedOneTimeCoreMs: r1(fixed17FullBuild),
        totalOneTimeMs: r1(dec17.probeSearchMedianMs + fixed17FullBuild),
        v21Z100Ms: r1(z17Full_100.median),
        v21Ci100: [r1(z17Full_100.ciLow), r1(z17Full_100.ciHigh)] as readonly [number, number],
        v21Guard100Ms: r1(z17Full_100.noiseFloorGuardMs),
        v21Win100: z17Full_100.v21Win && p17Pairs.allAnswerPassed && !p17Pairs.inconclusive,
        v21Z1000Ms: r1(z17Full_1000.median),
        v21Ci1000: [r1(z17Full_1000.ciLow), r1(z17Full_1000.ciHigh)] as readonly [number, number],
        v21Win1000: z17Full_1000.v21Win && p17Pairs.allAnswerPassed && !p17Pairs.inconclusive,
      },
      cleanPairs: p17Pairs.cleanPairs,
      inconclusive: p17Pairs.inconclusive,
      answerPassed: p17Pairs.allAnswerPassed,
    };
    results.push(row);
    console.log(
      "  " + row.workloadId + " (" + row.regime + " " + row.shape + ") free=" + row.bestFreeArm + "@" + row.sharedFreeMs +
        "ms | act=" + row.action + " art=" + row.billedArtifactCoreMs + "ms(amort=" + row.billedAmortizedBuildMs + "+ver=" + row.billedLoadVerifyMs + ")" +
        " 1x=" + row.totalOneTimeMs + "ms pj=" + row.freshShiyanMs + "ms (" + row.perJobDeltaPct + "%) | " +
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
    console.log("M717 DRY-RUN DEV PASSED:", JSON.stringify(summary));
    return;
  }

  const body = {
    milestone: "M717" as const,
    kind: isRepeat ? ("M717_SEALED_HELDOUT_REPEAT" as const) : ("M717_SEALED_HELDOUT_PRIMARY" as const),
    honestyLabels: M717_HONESTY_LABELS,
    executedAtUtc: new Date().toISOString(),
    seed: seedArg,
    freezeCommitSha,
    protocolSha256,
    prebuiltBilling: M717_PREBUILT_BILLING,
    prebuiltManifest: exp.prebuiltManifest,
    calibrationReuse: cal,
    ...(interruptedRerunNote ? { interruptedRerunNote } : {}),
    summary,
    results,
  };
  const receipt = { ...body, receiptSha256: sha256Canonical(body) };
  const outRel = isRepeat ? M717_HELDOUT_REPEAT_RECEIPT_REL_PATH : M717_HELDOUT_RECEIPT_REL_PATH;
  const outPath = path.join(process.cwd(), outRel);
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");
  console.log("SEALED M717 HELDOUT (" + (isRepeat ? "REPEAT" : "PRIMARY") + ") seed=" + seedArg + ": " + JSON.stringify(summary));
  console.log("  receipt=" + outRel + " sha=" + receipt.receiptSha256);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
