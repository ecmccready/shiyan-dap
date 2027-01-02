/**
 * M720 Sealed Held-Out / Repeat / Confirmatory Replication Runner (CPU_LIVE)
 *  - ONE CODE PATH with scripts/compare-m720-dev.ts (both call runM720UnifiedDecision).
 *  - Requires frozen m720-protocol.json committed BEFORE drawing any held-out seed (unless --dry-run-dev).
 *  - PRIMARY VERDICT = FULL-BUILD BILLING (each held-out workload charged its full artifact buildMs).
 *    Amortized billing (buildMs / 100) is reported alongside on every workload and summary.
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
import { runM720UnifiedDecision, verifyM720ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m720-decision-core";
import { loadM720VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m720-experience-store";
import {
  isM720SeedDisallowed,
  M720_BILLING,
  M720_HELDOUT_RECEIPT_REL_PATH,
  M720_HELDOUT_REPEAT_RECEIPT_REL_PATH,
  M720_HONESTY_LABELS,
  M720_PROTOCOL_REL_PATH,
  M720_PROTOCOL_V2_1,
  M720_REPLICATION_SEED1_REL_PATH,
  M720_REPLICATION_SEED2_REL_PATH,
} from "../src/lib/optimization-intelligence-plane/m720-protocol";

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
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

  const cal = verifyM720ReusedCalibration();
  assert.equal(cal.passed, true, "Calibration reuse check failed");
  const exp = loadM720VerifiedExperience();
  ensureM711Binaries();
  const host = readM711HostProfile();

  let freezeCommitSha = "DRY_RUN_DEV";
  let protocolSha256 = "DRY_RUN_DEV";

  if (!dryRunDev) {
    assert.equal(isM720SeedDisallowed(seed), false, "Disallowed seed: " + seed);
    const protoPath = path.join(process.cwd(), M720_PROTOCOL_REL_PATH);
    assert.ok(existsSync(protoPath), "Frozen protocol missing — commit freeze before held-out");
    const proto = JSON.parse(readFileSync(protoPath, "utf8")) as { protocolSha256: string; experienceReceiptSha256: string };
    const { protocolSha256: pSha, ...pBody } = proto as unknown as Record<string, unknown>;
    assert.equal(sha256Canonical(pBody), pSha, "Protocol SHA-256 mismatch");
    assert.equal(proto.experienceReceiptSha256, exp.receiptSha256, "Experience SHA-256 mismatch vs frozen protocol");
    protocolSha256 = String(pSha);
    freezeCommitSha = String(execSync("git log -n 1 --format=%H -- " + M720_PROTOCOL_REL_PATH, { encoding: "utf8" })).trim();
    assert.ok(freezeCommitSha.length >= 7, "Frozen protocol must be committed before drawing held-out seed");

    const priorRelPaths = [
      M720_HELDOUT_RECEIPT_REL_PATH,
      M720_HELDOUT_REPEAT_RECEIPT_REL_PATH,
      M720_REPLICATION_SEED1_REL_PATH,
      M720_REPLICATION_SEED2_REL_PATH,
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
  const runDir = "/tmp/m720-heldout-" + seed;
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

    const dec = await runM720UnifiedDecision({
      workload: w,
      bestFreeArm: sharedFree.arm,
      measuredBestFreeCoreMs: sharedFree.exec,
      bestFreeCandidate: sharedFree.lastCand,
      prebuiltManifest: exp.prebuiltManifest,
      priors: exp.priors,
      preProbeRoutingCoreMs: exp.preProbeRoutingCoreMs,
      host,
      noiseFloorPct: aa.noiseFloorPct,
      workDir: path.join(wDir, "M720"),
      searchSeeds: seeds,
      confirmSeed: seed + wi * 751,
      contextLabel: seed + ":" + w.workloadId + ":M720",
    });

    const f20 = dec.keptFallback ? sharedFree.exec : (dec.confirmation?.medianCandidateCoreMs ?? dec.candidateOnlyMedianCoreMs ?? sharedFree.exec);
    const fixedFullBuild = dec.fullUnamortizedBuildMs + dec.billedLoadVerifyMs + dec.verificationCoreMs;
    const fixedAmort = dec.billedAmortizedArtifactCoreMs + dec.verificationCoreMs;

    const p20Pairs = await measureM711InterleavedPairs({
      workload: w,
      freeCandidate: sharedFree.lastCand,
      shiyanCandidate: dec.deployedCandidate,
      pairs: M720_PROTOCOL_V2_1.interleavedPairs,
      seed: seed + wi * 263 + 720,
      workDir: path.join(wDir, "v21-M720"),
      tag: "m720",
    });

    const fullZ100 = exactWilcoxonHodgesLehmannCiV21({
      pairedBlockDiffs: p20Pairs.pairedDiffs,
      freeExecBlockMs: p20Pairs.freeExecMs,
      freeSearchSamples: sharedFree.searchSamples,
      shiyanSearchSamples: dec.probeSearchSamplesMs,
      fixedShiyanOneTimeCoreMs: fixedFullBuild,
      jobs: 100,
      aaNoiseFloorPct: aa.noiseFloorPct,
      alphaOneSided: M720_PROTOCOL_V2_1.alphaOneSided,
    });
    const fullZ1000 = exactWilcoxonHodgesLehmannCiV21({
      pairedBlockDiffs: p20Pairs.pairedDiffs,
      freeExecBlockMs: p20Pairs.freeExecMs,
      freeSearchSamples: sharedFree.searchSamples,
      shiyanSearchSamples: dec.probeSearchSamplesMs,
      fixedShiyanOneTimeCoreMs: fixedFullBuild,
      jobs: 1000,
      aaNoiseFloorPct: aa.noiseFloorPct,
      alphaOneSided: M720_PROTOCOL_V2_1.alphaOneSided,
    });
    const amortZ100 = exactWilcoxonHodgesLehmannCiV21({
      pairedBlockDiffs: p20Pairs.pairedDiffs,
      freeExecBlockMs: p20Pairs.freeExecMs,
      freeSearchSamples: sharedFree.searchSamples,
      shiyanSearchSamples: dec.probeSearchSamplesMs,
      fixedShiyanOneTimeCoreMs: fixedAmort,
      jobs: 100,
      aaNoiseFloorPct: aa.noiseFloorPct,
      alphaOneSided: M720_PROTOCOL_V2_1.alphaOneSided,
    });
    const amortZ1000 = exactWilcoxonHodgesLehmannCiV21({
      pairedBlockDiffs: p20Pairs.pairedDiffs,
      freeExecBlockMs: p20Pairs.freeExecMs,
      freeSearchSamples: sharedFree.searchSamples,
      shiyanSearchSamples: dec.probeSearchSamplesMs,
      fixedShiyanOneTimeCoreMs: fixedAmort,
      jobs: 1000,
      aaNoiseFloorPct: aa.noiseFloorPct,
      alphaOneSided: M720_PROTOCOL_V2_1.alphaOneSided,
    });

    const fullWin100 = fullZ100.v21Win && p20Pairs.allAnswerPassed && !p20Pairs.inconclusive;
    const fullWin1000 = fullZ1000.v21Win && p20Pairs.allAnswerPassed && !p20Pairs.inconclusive;
    const amortWin100 = amortZ100.v21Win && p20Pairs.allAnswerPassed && !p20Pairs.inconclusive;
    const amortWin1000 = amortZ1000.v21Win && p20Pairs.allAnswerPassed && !p20Pairs.inconclusive;
    const perJobDeltaPct = r2(((f20 - sharedFree.exec) / Math.max(1e-6, sharedFree.exec)) * 100);

    const row = {
      workloadId: w.workloadId,
      regime,
      isGemm,
      shape: w.m + "x" + w.n + "x" + w.k,
      aaNoiseFloorPct: r2(aa.noiseFloorPct),
      bestFreeArm: sharedFree.arm,
      sharedFreeMs: r2(sharedFree.exec),
      sharedFree100Ms: r1(sharedFree.total100),
      freshShiyanMs: r2(f20),
      perJobDeltaPct,
      searchedCandidateId: dec.searchedCandidateId,
      deployedCandidateId: dec.deployedCandidateId,
      action: dec.action,
      keptFallback: dec.keptFallback,
      fullUnamortizedBuildMs: r3(dec.fullUnamortizedBuildMs),
      billedAmortizedBuildMs: r3(dec.billedAmortizedBuildMs),
      billedLoadVerifyMs: r3(dec.billedLoadVerifyMs),
      probeMedianMs: r1(dec.probeSearchMedianMs),
      confirmCostMs: r1(dec.verificationCoreMs),
      totalFullBuildOneTimeMs: r1(dec.totalFullBuildOneTimeCoreMs),
      totalAmortizedOneTimeMs: r1(dec.totalAmortizedOneTimeCoreMs),
      preProbeReason: dec.preProbe.reason,
      gemmProbeGateReason: dec.gemmProbeGate.reason,
      paybackReason: dec.paybackGate?.reason ?? "N/A (" + dec.action + ")",
      answerPassed: p20Pairs.allAnswerPassed,
      inconclusive: p20Pairs.inconclusive,
      // PRIMARY: FULL-BUILD
      v21Z100Ms: r1(fullZ100.median),
      v21Ci100: [r1(fullZ100.ciLow), r1(fullZ100.ciHigh)] as readonly [number, number],
      v21Guard100Ms: r1(fullZ100.noiseFloorGuardMs),
      v21Win100: fullWin100,
      v21Z1000Ms: r1(fullZ1000.median),
      v21Ci1000: [r1(fullZ1000.ciLow), r1(fullZ1000.ciHigh)] as readonly [number, number],
      v21Guard1000Ms: r1(fullZ1000.noiseFloorGuardMs),
      v21Win1000: fullWin1000,
      // SECONDARY: AMORTIZED (/100)
      amortizedSensitivity: {
        v21Z100Ms: r1(amortZ100.median),
        v21Ci100: [r1(amortZ100.ciLow), r1(amortZ100.ciHigh)] as readonly [number, number],
        v21Guard100Ms: r1(amortZ100.noiseFloorGuardMs),
        v21Win100: amortWin100,
        v21Z1000Ms: r1(amortZ1000.median),
        v21Win1000: amortWin1000,
      },
    };
    results.push(row);
    console.log(
      w.workloadId + " (" + regime + ") | act=" + dec.action + " | delta=" + perJobDeltaPct + "% | " +
      "FULL: win=" + fullWin100 + " Z=" + row.v21Z100Ms + " [" + row.v21Ci100[0] + "," + row.v21Ci100[1] + "] g=" + row.v21Guard100Ms + " | " +
      "AMORT: win=" + amortWin100 + " Z=" + row.amortizedSensitivity.v21Z100Ms,
    );
  }

  const fullWins100 = results.filter((r) => r.v21Win100).length;
  const fullWins1000 = results.filter((r) => r.v21Win1000).length;
  const amortWins100 = results.filter((r) => r.amortizedSensitivity.v21Win100).length;
  const gemmFullWins100 = results.filter((r) => r.isGemm && r.v21Win100).length;
  const fusedFullWins100 = results.filter((r) => !r.isGemm && r.v21Win100).length;
  const worstPerJobDeltaPct = r2(Math.max(...results.map((r) => r.perJobDeltaPct)));
  const totalFullEcon100Ms = r1(results.reduce((a, r) => a + r.v21Z100Ms, 0));
  const totalAmortEcon100Ms = r1(results.reduce((a, r) => a + r.amortizedSensitivity.v21Z100Ms, 0));

  const summary = {
    primaryBilling: "FULL_BUILD" as const,
    v21Wins100: fullWins100,
    v21Wins1000: fullWins1000,
    gemmV21Wins100: gemmFullWins100,
    fusedV21Wins100: fusedFullWins100,
    totalWorkloads: results.length,
    totalFullBuildPairedEcon100Ms: totalFullEcon100Ms,
    amortizedV21Wins100: amortWins100,
    totalAmortizedPairedEcon100Ms: totalAmortEcon100Ms,
    worstPerJobDeltaPct,
    allAnswerPassed: results.every((r) => r.answerPassed),
    zeroInconclusive: results.every((r) => !r.inconclusive),
    verdict: fullWins100 >= 3 ? "FRONTIER_WIN_3_OF_4_FULL_BUILD" : "BELOW_3_OF_4_FULL_BUILD",
  };

  if (dryRunDev) {
    console.log("DRY_RUN_DEV PASS:", JSON.stringify(summary));
    return;
  }

  const kind =
    repSlot === 1
      ? "M720_CONFIRMATORY_REPLICATION_SEED1"
      : repSlot === 2
        ? "M720_CONFIRMATORY_REPLICATION_SEED2"
        : isRepeat
          ? "M720_SEALED_HELDOUT_REPEAT"
          : "M720_SEALED_HELDOUT";

  const outRel =
    repSlot === 1
      ? M720_REPLICATION_SEED1_REL_PATH
      : repSlot === 2
        ? M720_REPLICATION_SEED2_REL_PATH
        : isRepeat
          ? M720_HELDOUT_REPEAT_RECEIPT_REL_PATH
          : M720_HELDOUT_RECEIPT_REL_PATH;

  const body = {
    milestone: "M720" as const,
    kind,
    honestyLabels: M720_HONESTY_LABELS,
    executedAtUtc: new Date().toISOString(),
    seed,
    freezeCommitSha,
    protocolSha256,
    billing: M720_BILLING,
    prebuiltManifest: exp.prebuiltManifest,
    calibrationReuse: cal,
    summary,
    results,
  };
  const receipt = { ...body, receiptSha256: sha256Canonical(body) };
  writeFileSync(path.join(process.cwd(), outRel), JSON.stringify(receipt, null, 2) + "\n");
  console.log("\nSEALED:", outRel, "verdict:", summary.verdict, "full=" + fullWins100 + "/4 amort=" + amortWins100 + "/4 sha:", receipt.receiptSha256.slice(0, 16));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
