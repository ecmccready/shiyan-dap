/**
 * M721 Sealed Held-Out / Repeat / Confirmatory Replication Runner (CPU_LIVE)
 *  - ONE CODE PATH with scripts/compare-m721-dev.ts (both call runM721UnifiedDecision).
 *  - Requires frozen m721-protocol.json committed BEFORE drawing any held-out seed (unless --dry-run-dev).
 *  - PRIMARY VERDICT = FULL-BUILD BILLING (full build + load/verify + 100% of extra probe pairs).
 *    Amortized billing (build/100) reported alongside.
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
  measureM711Aa,
  measureM711InterleavedPairs,
  runM711BaselineArm,
} from "../src/lib/optimization-intelligence-plane/m711-engine";
import { ensureM711Binaries, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { m712RegimeFor } from "../src/lib/optimization-intelligence-plane/m712-archive";
import { runM721UnifiedDecision, verifyM721ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m721-decision-core";
import { loadM721VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m721-experience-store";
import {
  isM721SeedDisallowed,
  M721_BILLING,
  M721_HELDOUT_RECEIPT_REL_PATH,
  M721_HELDOUT_REPEAT_RECEIPT_REL_PATH,
  M721_HONESTY_LABELS,
  M721_PROTOCOL_REL_PATH,
  M721_PROTOCOL_V2_1,
  M721_REPLICATION_PREREG_REL_PATH,
  M721_REPLICATION_SEED1_REL_PATH,
  M721_REPLICATION_SEED2_REL_PATH,
} from "../src/lib/optimization-intelligence-plane/m721-protocol";

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;
const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const dryRunDev = args.includes("--dry-run-dev");
  const isRepeat = args.includes("--repeat");
  const repSlotArg = args.find((a) => a.startsWith("--replication-slot="))?.split("=")[1];
  const repSlot = repSlotArg ? Number(repSlotArg) : 0;
  const seedArg = args.find((a) => a.startsWith("--seed="))?.split("=")[1];
  if (!seedArg) throw new Error("Missing --seed=<int>");
  const seed = Number(seedArg);
  assert.ok(Number.isInteger(seed) && seed > 0, "Invalid seed");

  const cal = verifyM721ReusedCalibration();
  assert.equal(cal.passed, true, "Calibration reuse check failed");
  const exp = loadM721VerifiedExperience();
  ensureM711Binaries();
  const host = readM711HostProfile();

  let freezeCommitSha = "DRY_RUN_DEV";
  let protocolSha256 = "DRY_RUN_DEV";
  let preregistrationSha256: string | undefined;
  let preregistrationCommitSha: string | undefined;

  if (!dryRunDev) {
    assert.equal(isM721SeedDisallowed(seed), false, "Disallowed seed: " + seed);
    const protoPath = path.join(process.cwd(), M721_PROTOCOL_REL_PATH);
    assert.ok(existsSync(protoPath), "Frozen protocol missing — commit freeze before held-out");
    const proto = JSON.parse(readFileSync(protoPath, "utf8")) as { protocolSha256: string; experienceReceiptSha256: string };
    const { protocolSha256: pSha, ...pBody } = proto as unknown as Record<string, unknown>;
    assert.equal(sha256Canonical(pBody), pSha, "Protocol SHA-256 mismatch");
    assert.equal(proto.experienceReceiptSha256, exp.receiptSha256, "Experience SHA-256 mismatch vs frozen protocol");
    protocolSha256 = String(pSha);
    freezeCommitSha = String(execSync("git log -n 1 --format=%H -- " + M721_PROTOCOL_REL_PATH, { encoding: "utf8" })).trim();
    assert.ok(freezeCommitSha.length >= 7, "Frozen protocol must be committed before drawing held-out seed");

    if (repSlot === 1 || repSlot === 2) {
      const preregPath = path.join(process.cwd(), M721_REPLICATION_PREREG_REL_PATH);
      assert.ok(existsSync(preregPath), "Replication preregistration missing");
      const prereg = JSON.parse(readFileSync(preregPath, "utf8")) as { receiptSha256: string };
      const { receiptSha256: prSha, ...prBody } = prereg as unknown as Record<string, unknown>;
      assert.equal(sha256Canonical(prBody), prSha, "Preregistration SHA-256 mismatch");
      preregistrationSha256 = String(prSha);
      preregistrationCommitSha = String(execSync("git log -n 1 --format=%H -- " + M721_REPLICATION_PREREG_REL_PATH, { encoding: "utf8" })).trim();
      assert.ok(preregistrationCommitSha.length >= 7, "Preregistration must be committed before replication seed");
    }

    const priorRelPaths = [
      M721_HELDOUT_RECEIPT_REL_PATH,
      M721_HELDOUT_REPEAT_RECEIPT_REL_PATH,
      M721_REPLICATION_SEED1_REL_PATH,
      M721_REPLICATION_SEED2_REL_PATH,
    ];
    for (const rel of priorRelPaths) {
      const p = path.join(process.cwd(), rel);
      if (existsSync(p)) {
        const prev = JSON.parse(readFileSync(p, "utf8")) as { seed?: number };
        assert.notEqual(prev.seed, seed, "Seed " + seed + " already sealed in " + rel);
      }
    }
  }

  const ws = deriveWorkloads(seed, dryRunDev ? ("dev" as "heldout") : "heldout").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
  const runDir = "/tmp/m721-heldout-" + seed;
  mkdirSync(runDir, { recursive: true });

  const results = [];
  for (let wi = 0; wi < ws.length; wi++) {
    const w = ws[wi]!;
    const regime = m712RegimeFor(w);
    const isGemm = w.kernelFamily === "batched_gemm";
    const wDir = path.join(runDir, w.workloadId);
    mkdirSync(wDir, { recursive: true });

    const aa = await measureM711Aa(w, path.join(wDir, "aa"), seed + wi * 31);
    const seeds = searchSeedsFor(seed, wi, 5);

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
        recs.push(await runM711BaselineArm({ arm, workload: w, budget: 1, seed: s, workDir: path.join(wDir, "free-" + arm + "-" + s) }));
      }
      const searchSamples = recs.map((r) => r.searchCostMs);
      const execSamples = recs.map((r) => r.chosen.costMs);
      const search = median(searchSamples);
      const exec = median(execSamples);
      freeByArm.push({ arm, search, searchSamples, exec, execSamples, total100: search + 100 * exec, lastCand: recs[recs.length - 1]!.chosen.candidate });
    }
    freeByArm.sort((a, b) => a.total100 - b.total100);
    const sharedFree = freeByArm[0]!;

    const dec = await runM721UnifiedDecision({
      workload: w,
      bestFreeArm: sharedFree.arm,
      measuredBestFreeCoreMs: sharedFree.exec,
      bestFreeCandidate: sharedFree.lastCand,
      prebuiltManifest: exp.prebuiltManifest,
      preProbePriors: exp.preProbePriors,
      preProbeRoutingCoreMs: exp.preProbeRoutingCoreMs,
      classPriors: exp.classPriors,
      config: exp.selectedConfig,
      host,
      noiseFloorPct: aa.noiseFloorPct,
      workDir: path.join(wDir, "M721"),
      searchSeeds: seeds,
      confirmSeed: seed + wi * 751,
      contextLabel: seed + ":" + w.workloadId + ":M721",
    });

    const f21 = dec.keptFallback ? sharedFree.exec : (dec.candidateOnlyMedianCoreMs ?? sharedFree.exec);
    const fixedFullBuild = dec.fullUnamortizedBuildMs + dec.billedLoadVerifyMs + dec.extraProbeCoreMs;
    const fixedAmort = dec.billedAmortizedArtifactCoreMs + dec.extraProbeCoreMs;

    const p21Pairs = await measureM711InterleavedPairs({
      workload: w,
      freeCandidate: sharedFree.lastCand,
      shiyanCandidate: dec.deployedCandidate,
      pairs: M721_PROTOCOL_V2_1.interleavedPairs,
      seed: seed + wi * 263 + 721,
      workDir: path.join(wDir, "v21-M721"),
      tag: "m721",
    });

    const fullZ100 = exactWilcoxonHodgesLehmannCiV21({
      pairedBlockDiffs: p21Pairs.pairedDiffs,
      freeExecBlockMs: p21Pairs.freeExecMs,
      freeSearchSamples: sharedFree.searchSamples,
      shiyanSearchSamples: dec.probeSearchSamplesMs,
      fixedShiyanOneTimeCoreMs: fixedFullBuild,
      jobs: 100,
      aaNoiseFloorPct: aa.noiseFloorPct,
      alphaOneSided: M721_PROTOCOL_V2_1.alphaOneSided,
    });
    const fullZ1000 = exactWilcoxonHodgesLehmannCiV21({
      pairedBlockDiffs: p21Pairs.pairedDiffs,
      freeExecBlockMs: p21Pairs.freeExecMs,
      freeSearchSamples: sharedFree.searchSamples,
      shiyanSearchSamples: dec.probeSearchSamplesMs,
      fixedShiyanOneTimeCoreMs: fixedFullBuild,
      jobs: 1000,
      aaNoiseFloorPct: aa.noiseFloorPct,
      alphaOneSided: M721_PROTOCOL_V2_1.alphaOneSided,
    });
    const amortZ100 = exactWilcoxonHodgesLehmannCiV21({
      pairedBlockDiffs: p21Pairs.pairedDiffs,
      freeExecBlockMs: p21Pairs.freeExecMs,
      freeSearchSamples: sharedFree.searchSamples,
      shiyanSearchSamples: dec.probeSearchSamplesMs,
      fixedShiyanOneTimeCoreMs: fixedAmort,
      jobs: 100,
      aaNoiseFloorPct: aa.noiseFloorPct,
      alphaOneSided: M721_PROTOCOL_V2_1.alphaOneSided,
    });
    const amortZ1000 = exactWilcoxonHodgesLehmannCiV21({
      pairedBlockDiffs: p21Pairs.pairedDiffs,
      freeExecBlockMs: p21Pairs.freeExecMs,
      freeSearchSamples: sharedFree.searchSamples,
      shiyanSearchSamples: dec.probeSearchSamplesMs,
      fixedShiyanOneTimeCoreMs: fixedAmort,
      jobs: 1000,
      aaNoiseFloorPct: aa.noiseFloorPct,
      alphaOneSided: M721_PROTOCOL_V2_1.alphaOneSided,
    });

    const fullWin100 = fullZ100.v21Win && p21Pairs.allAnswerPassed && !p21Pairs.inconclusive;
    const fullWin1000 = fullZ1000.v21Win && p21Pairs.allAnswerPassed && !p21Pairs.inconclusive;
    const amortWin100 = amortZ100.v21Win && p21Pairs.allAnswerPassed && !p21Pairs.inconclusive;
    const amortWin1000 = amortZ1000.v21Win && p21Pairs.allAnswerPassed && !p21Pairs.inconclusive;
    const perJobDeltaPct = r2(((f21 - sharedFree.exec) / Math.max(1e-6, sharedFree.exec)) * 100);

    console.log(
      "[HELDOUT] " + w.workloadId + " (" + regime + "): " + dec.action +
      " pairs=" + dec.totalPairsRun + " (retry=" + dec.retryPairsRun + ", extraProbe=" + r1(dec.extraProbeCoreMs) + "ms)" +
      " delta=" + perJobDeltaPct + "% fullZ100=" + r1(fullZ100.median) + " [" + r1(fullZ100.ciLow) + "," + r1(fullZ100.ciHigh) + "] win=" + fullWin100 +
      " amortWin=" + amortWin100,
    );

    results.push({
      workloadId: w.workloadId,
      regime,
      specialistClass: dec.specialistClass,
      isGemm,
      aaNoiseFloorPct: r2(aa.noiseFloorPct),
      bestFreeArm: sharedFree.arm,
      sharedFreeMs: r2(sharedFree.exec),
      sharedFree100Ms: r1(sharedFree.total100),
      action: dec.action,
      keptFallback: dec.keptFallback,
      searchedCandidateId: dec.searchedCandidateId,
      deployedCandidateId: dec.deployedCandidateId,
      basePairsRun: dec.basePairsRun,
      retryPairsRun: dec.retryPairsRun,
      totalPairsRun: dec.totalPairsRun,
      probeMedianMs: r1(dec.probeSearchMedianMs),
      extraProbeCoreMs: r1(dec.extraProbeCoreMs),
      fullUnamortizedBuildMs: r1(dec.fullUnamortizedBuildMs),
      billedAmortizedBuildMs: Math.round(dec.billedAmortizedBuildMs * 1000) / 1000,
      billedLoadVerifyMs: Math.round(dec.billedLoadVerifyMs * 1000) / 1000,
      fullBuildOneTimeMs: r1(dec.totalFullBuildOneTimeCoreMs),
      amortizedOneTimeMs: r1(dec.totalAmortizedOneTimeCoreMs),
      freshShiyanMs: r2(f21),
      perJobDeltaPct,
      initialProbeGate: dec.initialProbeGate,
      finalProbeGate: dec.finalProbeGate,
      fullBuildV21Z100Ms: r1(fullZ100.median),
      fullBuildV21Ci100: [r1(fullZ100.ciLow), r1(fullZ100.ciHigh)],
      fullBuildV21Guard100Ms: r1(fullZ100.noiseFloorGuardMs),
      fullBuildV21Win100: fullWin100,
      fullBuildV21Z1000Ms: r1(fullZ1000.median),
      fullBuildV21Win1000: fullWin1000,
      amortizedV21Z100Ms: r1(amortZ100.median),
      amortizedV21Ci100: [r1(amortZ100.ciLow), r1(amortZ100.ciHigh)],
      amortizedV21Win100: amortWin100,
      amortizedV21Z1000Ms: r1(amortZ1000.median),
      amortizedV21Win1000: amortWin1000,
      answerPassed: p21Pairs.allAnswerPassed,
      inconclusive: p21Pairs.inconclusive,
    });
  }

  const v21Wins100 = results.filter((r) => r.fullBuildV21Win100).length;
  const v21Wins1000 = results.filter((r) => r.fullBuildV21Win1000).length;
  const amortizedV21Wins100 = results.filter((r) => r.amortizedV21Win100).length;
  const amortizedV21Wins1000 = results.filter((r) => r.amortizedV21Win1000).length;
  const worstPerJobDeltaPct = r2(Math.max(...results.map((r) => r.perJobDeltaPct)));
  const totalFullBuildPairedEcon100Ms = r1(results.reduce((a, r) => a + r.fullBuildV21Z100Ms, 0));
  const totalAmortizedPairedEcon100Ms = r1(results.reduce((a, r) => a + r.amortizedV21Z100Ms, 0));
  const fallbacks = results.filter((r) => r.keptFallback).length;
  const retries = results.filter((r) => r.retryPairsRun > 0).length;
  const verdict = v21Wins100 >= 3 && worstPerJobDeltaPct <= 5.0 ? "PASS_3_OF_4_FULL_BUILD" : "NO_FRONTIER_WIN_FULL_BUILD";

  const kind = dryRunDev
    ? "m721_dry_run_dev"
    : repSlot === 1
      ? "m721_confirmatory_replication_seed1"
      : repSlot === 2
        ? "m721_confirmatory_replication_seed2"
        : isRepeat
          ? "m721_sealed_heldout_repeat"
          : "m721_sealed_heldout";

  const body = {
    milestone: "M721",
    kind,
    ...(repSlot > 0 ? { slot: repSlot, preregistrationSha256, preregistrationCommitSha } : {}),
    honestyLabels: M721_HONESTY_LABELS,
    executedAtUtc: new Date().toISOString(),
    seed,
    freezeCommitSha,
    protocolSha256,
    billing: M721_BILLING,
    selectedConfig: exp.selectedConfig,
    prebuiltManifest: exp.prebuiltManifest,
    calibrationReuse: cal,
    summary: {
      v21Wins100,
      v21Wins1000,
      amortizedV21Wins100,
      amortizedV21Wins1000,
      worstPerJobDeltaPct,
      totalFullBuildPairedEcon100Ms,
      totalAmortizedPairedEcon100Ms,
      fallbacks,
      retries,
      verdict,
    },
    results,
  };
  const receipt = { ...body, receiptSha256: sha256Canonical(body) };

  if (!dryRunDev) {
    const outRel =
      repSlot === 1
        ? M721_REPLICATION_SEED1_REL_PATH
        : repSlot === 2
          ? M721_REPLICATION_SEED2_REL_PATH
          : isRepeat
            ? M721_HELDOUT_REPEAT_RECEIPT_REL_PATH
            : M721_HELDOUT_RECEIPT_REL_PATH;
    writeFileSync(path.join(process.cwd(), outRel), JSON.stringify(receipt, null, 2) + "\n", "utf8");
    console.log("SEALED " + outRel + " sha=" + receipt.receiptSha256.slice(0, 12));
  } else {
    console.log("DRY RUN DEV PASS: full=" + v21Wins100 + "/4 amort=" + amortizedV21Wins100 + "/4");
  }
  console.log(JSON.stringify(receipt.summary, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
