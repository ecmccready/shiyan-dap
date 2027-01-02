/**
 * M723 Medium-GEMM Specialist Sealed Held-Out / Repeat Runner (CPU_LIVE):
 *  - ONE CODE PATH with scripts/compare-m723-dev.ts (medium_gemm -> runM723UnifiedDecision + m722-engine.ts).
 *  - Other 3 classes (small_gemm, small_fused, medium_fused) run through the UNCHANGED frozen M722 path
 *    (runM721UnifiedDecision with M721 experience & M720 binaries) on the same 4 seeds as a no-regression check.
 *  - Requires frozen m723-protocol.json committed BEFORE drawing any held-out seeds (unless --dry-run-dev).
 *  - Primary verdict = medium_gemm >= 3/4 full-build v2.1 N=100 wins, worst <= +5%, plus other classes worst <= +5%.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { median } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { deriveWorkloads, searchSeedsFor } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { runM711BaselineArm } from "../src/lib/optimization-intelligence-plane/m711-engine";
import { ensureM711Binaries, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { m712RegimeFor } from "../src/lib/optimization-intelligence-plane/m712-archive";
import { runM721UnifiedDecision, verifyM721ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m721-decision-core";
import { loadM721VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m721-experience-store";
import {
  exactWilcoxonHodgesLehmannCiV21,
  M722_MEASUREMENT_CONFIG,
  measureM722Aa,
  measureM722InterleavedPairs,
} from "../src/lib/optimization-intelligence-plane/m722-engine";
import { runM723UnifiedDecision } from "../src/lib/optimization-intelligence-plane/m723-decision-core";
import { loadM723VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m723-experience-store";
import { verifyM723ReusedM722Calibration } from "../src/lib/optimization-intelligence-plane/m723-levers";
import {
  isM723SeedDisallowed,
  M723_BILLING,
  M723_HELDOUT_RECEIPT_REL_PATH,
  M723_HELDOUT_REPEAT_RECEIPT_REL_PATH,
  M723_HONESTY_LABELS,
  M723_PROTOCOL_REL_PATH,
  M723_PROTOCOL_V2_1,
  M723_REDIRECT_RECORD,
} from "../src/lib/optimization-intelligence-plane/m723-protocol";

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;
const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const dryRunDev = args.includes("--dry-run-dev");
  const isRepeat = args.includes("--repeat");
  const seedsArg = args.find((a) => a.startsWith("--seeds="))?.split("=")[1];
  if (!seedsArg) throw new Error("Missing --seeds=s1,s2,s3,s4");
  const seeds = seedsArg.split(",").map(Number);
  assert.equal(seeds.length, dryRunDev ? 1 : 4, dryRunDev ? "Dry run takes 1 seed" : "Held-out/repeat requires exactly 4 fresh seeds");
  for (const s of seeds) assert.ok(Number.isInteger(s) && s > 0, "Invalid seed: " + s);

  const m711Cal = verifyM721ReusedCalibration();
  assert.equal(m711Cal.passed, true, "m711-engine.ts untouched check failed");
  const m722Cal = verifyM723ReusedM722Calibration();
  assert.equal(m722Cal.passed, true, "m722-engine.ts calibration reuse check failed");

  let freezeCommitSha = "DRY_RUN_DEV";
  let protocolSha256 = "DRY_RUN_DEV";
  if (!dryRunDev) {
    for (const s of seeds) assert.ok(!isM723SeedDisallowed(s), "Seed " + s + " is disallowed for M723 held-out");
    assert.equal(new Set(seeds).size, 4, "Seeds must be distinct");
    const protoPath = path.join(process.cwd(), M723_PROTOCOL_REL_PATH);
    assert.ok(existsSync(protoPath), "Frozen m723-protocol.json missing — freeze and commit first");
    const proto = JSON.parse(readFileSync(protoPath, "utf8")) as {
      protocolSha256: string;
      m722EngineSha256: string;
    };
    const { protocolSha256: pSha, ...pBody } = proto as unknown as Record<string, unknown>;
    assert.equal(sha256Canonical(pBody), pSha, "m723-protocol.json SHA-256 mismatch");
    assert.equal(proto.m722EngineSha256, m722Cal.m722EngineSha256, "m722-engine.ts changed after freeze");
    protocolSha256 = String(pSha);
    freezeCommitSha = String(
      execSync("git log -n 1 --format=%H -- " + M723_PROTOCOL_REL_PATH, { encoding: "utf8" }),
    ).trim();
    assert.ok(freezeCommitSha.length >= 7, "m723-protocol.json must be committed BEFORE drawing held-out seeds");
  }

  const outRel = dryRunDev
    ? null
    : isRepeat
      ? M723_HELDOUT_REPEAT_RECEIPT_REL_PATH
      : M723_HELDOUT_RECEIPT_REL_PATH;
  if (outRel && existsSync(path.join(process.cwd(), outRel))) {
    throw new Error("Sealed receipt already exists (refusing overwrite): " + outRel);
  }

  const host = readM711HostProfile();
  ensureM711Binaries();
  const m721Exp = loadM721VerifiedExperience();
  const m723Exp = loadM723VerifiedExperience();

  const workRoot = "/tmp/m723-ho-" + (isRepeat ? "repeat" : "primary") + "-" + seeds[0];
  mkdirSync(workRoot, { recursive: true });

  const mediumGemmResults = [];
  const otherClassResults = [];

  for (const seed of seeds) {
    const ws = deriveWorkloads(seed, dryRunDev ? "train" : "heldout").filter(
      (w): w is MatrixWorkload => w.family === "small_matrix_kernel",
    );
    for (let wi = 0; wi < ws.length; wi++) {
      const w = ws[wi]!;
      const regime = m712RegimeFor(w);
      if (dryRunDev && regime !== "medium_gemm") continue;
      const wDir = path.join(workRoot, seed + "_" + w.workloadId);
      mkdirSync(wDir, { recursive: true });

      const aa = await measureM722Aa(w, path.join(wDir, "aa"), seed + wi * 31 + 11, dryRunDev ? { blocks: 4 } : undefined);
      const sSeeds = searchSeedsFor(seed, 8);

      const freeByArm: {
        arm: BaselineArmId;
        search: number;
        searchSamples: number[];
        exec: number;
        total100: number;
        lastCand: CandidateSpec;
      }[] = [];
      for (const arm of FREE_ARMS) {
        const recs = [];
        for (const s of sSeeds) {
          recs.push(
            await runM711BaselineArm({
              arm,
              workload: w,
              budget: 1,
              seed: s,
              workDir: path.join(wDir, "free-" + arm + "-" + s),
            }),
          );
        }
        const searchSamples = recs.map((r) => r.searchCostMs);
        const execSamples = recs.map((r) => r.chosen.costMs);
        const search = median(searchSamples);
        const exec = median(execSamples);
        freeByArm.push({
          arm,
          search,
          searchSamples,
          exec,
          total100: search + 100 * exec,
          lastCand: recs[recs.length - 1]!.chosen.candidate,
        });
      }
      freeByArm.sort((a, b) => a.total100 - b.total100);
      const sharedFree = freeByArm[0]!;

      // medium_gemm -> M723 specialist; other 3 classes -> unchanged frozen M722 path
      const dec =
        regime === "medium_gemm"
          ? await runM723UnifiedDecision({
              workload: w,
              bestFreeArm: sharedFree.arm,
              measuredBestFreeCoreMs: sharedFree.exec,
              bestFreeCandidate: sharedFree.lastCand,
              prebuiltManifest: m723Exp.prebuiltManifest,
              preProbePriors: m723Exp.preProbePriors,
              preProbeRoutingCoreMs: m723Exp.preProbeRoutingCoreMs,
              classPriors: m723Exp.classPriors,
              config: m723Exp.selectedConfig,
              host,
              noiseFloorPct: aa.noiseFloorPct,
              workDir: path.join(wDir, "M723"),
              searchSeeds: sSeeds,
              confirmSeed: seed + wi * 751,
              contextLabel: seed + ":" + w.workloadId + ":M723",
            })
          : await runM721UnifiedDecision({
              workload: w,
              bestFreeArm: sharedFree.arm,
              measuredBestFreeCoreMs: sharedFree.exec,
              bestFreeCandidate: sharedFree.lastCand,
              prebuiltManifest: m721Exp.prebuiltManifest,
              preProbePriors: m721Exp.preProbePriors,
              preProbeRoutingCoreMs: m721Exp.preProbeRoutingCoreMs,
              classPriors: m721Exp.classPriors,
              config: m721Exp.selectedConfig,
              host,
              noiseFloorPct: aa.noiseFloorPct,
              workDir: path.join(wDir, "M722-unchanged"),
              searchSeeds: sSeeds,
              confirmSeed: seed + wi * 751,
              contextLabel: seed + ":" + w.workloadId + ":M722-unchanged",
            });

      const fCand = dec.keptFallback ? sharedFree.exec : (dec.candidateOnlyMedianCoreMs ?? sharedFree.exec);
      const fixedFullBuild = dec.fullUnamortizedBuildMs + dec.billedLoadVerifyMs + dec.extraProbeCoreMs;
      const fixedAmort = dec.billedAmortizedArtifactCoreMs + dec.extraProbeCoreMs;

      const pairs = await measureM722InterleavedPairs({
        workload: w,
        freeCandidate: sharedFree.lastCand,
        shiyanCandidate: dec.deployedCandidate,
        blocks: dryRunDev ? 4 : M723_PROTOCOL_V2_1.interleavedBlocks,
        seed: seed + wi * 263 + 723,
        workDir: path.join(wDir, "v21"),
        tag: regime === "medium_gemm" ? "m723" : "m722",
      });

      const fullZ100 = exactWilcoxonHodgesLehmannCiV21({
        pairedBlockDiffs: pairs.pairedDiffs,
        freeExecBlockMs: pairs.freeExecMs,
        freeSearchSamples: sharedFree.searchSamples,
        shiyanSearchSamples: dec.probeSearchSamplesMs,
        fixedShiyanOneTimeCoreMs: fixedFullBuild,
        jobs: 100,
        aaNoiseFloorPct: aa.noiseFloorPct,
        alphaOneSided: M723_PROTOCOL_V2_1.alphaOneSided,
      });
      const amortZ100 = exactWilcoxonHodgesLehmannCiV21({
        pairedBlockDiffs: pairs.pairedDiffs,
        freeExecBlockMs: pairs.freeExecMs,
        freeSearchSamples: sharedFree.searchSamples,
        shiyanSearchSamples: dec.probeSearchSamplesMs,
        fixedShiyanOneTimeCoreMs: fixedAmort,
        jobs: 100,
        aaNoiseFloorPct: aa.noiseFloorPct,
        alphaOneSided: M723_PROTOCOL_V2_1.alphaOneSided,
      });

      const fullWin100 = fullZ100.v21Win && pairs.allAnswerPassed && !pairs.inconclusive;
      const amortWin100 = amortZ100.v21Win && pairs.allAnswerPassed && !pairs.inconclusive;
      const perJobDeltaPct = r2(((fCand - sharedFree.exec) / Math.max(0.1, sharedFree.exec)) * 100);

      const rec = {
        seed,
        workloadId: w.workloadId,
        regime,
        decisionStack: regime === "medium_gemm" ? "M723_SPECIALIST" : "M722_UNCHANGED",
        dims: { batch: w.batchCount, m: w.m, n: w.n, k: w.k },
        aaNoiseFloorPct: r2(aa.noiseFloorPct),
        bestFreeArm: sharedFree.arm,
        sharedFreeMs: r2(sharedFree.exec),
        sharedFree100Ms: r1(sharedFree.total100),
        action: dec.action,
        keptFallback: dec.keptFallback,
        deployedCandidateId: dec.deployedCandidateId,
        basePairsRun: dec.basePairsRun,
        retryPairsRun: dec.retryPairsRun,
        probeMedianMs: r1(dec.probeSearchMedianMs),
        extraProbeCoreMs: r1(dec.extraProbeCoreMs),
        fullUnamortizedBuildMs: r1(dec.fullUnamortizedBuildMs),
        fullBuildOneTimeMs: r1(dec.totalFullBuildOneTimeCoreMs),
        freshShiyanMs: r2(fCand),
        perJobDeltaPct,
        fullBuildV21Z100Ms: r1(fullZ100.median),
        fullBuildV21Ci100: [r1(fullZ100.ciLow), r1(fullZ100.ciHigh)],
        fullBuildV21Guard100Ms: r1(fullZ100.noiseFloorGuardMs),
        fullBuildV21Win100: fullWin100,
        amortizedV21Z100Ms: r1(amortZ100.median),
        amortizedV21Ci100: [r1(amortZ100.ciLow), r1(amortZ100.ciHigh)],
        amortizedV21Win100: amortWin100,
        cleanBlocks: pairs.cleanPairs,
        inconclusive: pairs.inconclusive,
        answerPassed: pairs.allAnswerPassed,
      };
      if (regime === "medium_gemm") mediumGemmResults.push(rec);
      else otherClassResults.push(rec);

      console.log(
        "[M723-ho] " + w.workloadId + " (" + regime + ", " + rec.decisionStack + ") " +
        dec.action + " d=" + perJobDeltaPct + "% b=" + r1(dec.fullUnamortizedBuildMs) + "ms" +
        " fbZ100=" + r1(fullZ100.median) + " CI=[" + r1(fullZ100.ciLow) + "," + r1(fullZ100.ciHigh) + "] grd=" + r1(fullZ100.noiseFloorGuardMs) +
        " fbWin=" + fullWin100 + " amWin=" + amortWin100,
      );
    }
  }

  if (dryRunDev) {
    console.log("PASS [M723 dry-run-dev succeeded]");
    return;
  }

  const mgFullWins = mediumGemmResults.filter((r) => r.fullBuildV21Win100).length;
  const mgAmortWins = mediumGemmResults.filter((r) => r.amortizedV21Win100).length;
  const mgWorstDelta = r2(Math.max(...mediumGemmResults.map((r) => r.perJobDeltaPct)));
  const mgTotalFullEcon = r1(mediumGemmResults.reduce((a, r) => a + r.fullBuildV21Z100Ms, 0));
  const mgTotalAmortEcon = r1(mediumGemmResults.reduce((a, r) => a + r.amortizedV21Z100Ms, 0));

  const otherFullWins = otherClassResults.filter((r) => r.fullBuildV21Win100).length;
  const otherAmortWins = otherClassResults.filter((r) => r.amortizedV21Win100).length;
  const otherWorstDelta = r2(Math.max(...otherClassResults.map((r) => r.perJobDeltaPct)));
  const otherNoRegressionPassed = otherWorstDelta <= 5.0 && otherClassResults.every((r) => r.answerPassed);

  const verdict =
    mgFullWins >= 3 && mgWorstDelta <= 5.0 && otherNoRegressionPassed
      ? mgFullWins === 4
        ? "PASS_4_OF_4_MEDIUM_GEMM_FULL_BUILD"
        : "PASS_3_OF_4_MEDIUM_GEMM_FULL_BUILD"
      : "FAIL_MEDIUM_GEMM_FULL_BUILD";

  const body = {
    milestone: "M723",
    kind: isRepeat ? "m723_sealed_heldout_repeat" : "m723_sealed_heldout",
    redirectRecord: M723_REDIRECT_RECORD,
    honestyLabels: M723_HONESTY_LABELS,
    executedAtUtc: new Date().toISOString(),
    seeds,
    freezeCommitSha,
    protocolSha256,
    measurementConfig: M722_MEASUREMENT_CONFIG,
    m722EngineSha256: m722Cal.m722EngineSha256,
    m722AaCalibrationReceiptSha256: m722Cal.aaCalibrationReceiptSha256,
    m723ExperienceReceiptSha256: m723Exp.receiptSha256,
    billing: M723_BILLING,
    mediumGemmSummary: {
      total: mediumGemmResults.length,
      fullBuildWins: mgFullWins,
      amortizedWins: mgAmortWins,
      worstPerJobDeltaPct: mgWorstDelta,
      totalFullBuildPairedEcon100Ms: mgTotalFullEcon,
      totalAmortizedPairedEcon100Ms: mgTotalAmortEcon,
      preCompileSkips: mediumGemmResults.filter((r) => r.action === "PRE_PROBE_SKIP").length,
      fallbacks: mediumGemmResults.filter((r) => r.keptFallback).length,
      verdict,
    },
    otherClassesNoRegressionSummary: {
      total: otherClassResults.length,
      fullBuildWins: otherFullWins,
      amortizedWins: otherAmortWins,
      worstPerJobDeltaPct: otherWorstDelta,
      noRegressionPassed: otherNoRegressionPassed,
    },
    mediumGemmResults,
    otherClassResults,
  };
  const receipt = { ...body, receiptSha256: sha256Canonical(body) };
  writeFileSync(path.join(process.cwd(), outRel!), JSON.stringify(receipt, null, 2) + "\n", "utf8");
  console.log("[M723-ho] SEALED " + outRel + " verdict=" + verdict + " mg=" + mgFullWins + "/4 otherNoReg=" + otherNoRegressionPassed);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
