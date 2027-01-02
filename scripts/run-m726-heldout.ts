/**
 * M726 Sealed Held-Out / Repeat Runner (CPU_LIVE):
 *  - Requires frozen m726-protocol.json committed BEFORE held-out seeds are drawn.
 *  - Runs 4 fresh 726xxxxx seeds:
 *      * Primary: medium_gemm workloads across the 4 seeds (>= 3/4 full-build v2.1 N=100 wins, worst paired <= +5%).
 *      * No-regression check: the other 3 workload classes on each seed (worst paired <= +5%).
 *  - Uses ONE CODE PATH: runM726UnifiedDecision + measureM722InterleavedPairs + measureM722Aa.
 */
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { median } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { deriveWorkloads, searchSeedsFor } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { runM711BaselineArm } from "../src/lib/optimization-intelligence-plane/m711-engine";
import { ensureM711Binaries, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { m712RegimeFor } from "../src/lib/optimization-intelligence-plane/m712-archive";
import { verifyM721ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m721-decision-core";
import { loadM721VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m721-experience-store";
import {
  exactWilcoxonHodgesLehmannCiV21,
  M722_MEASUREMENT_CONFIG,
  measureM722Aa,
  measureM722InterleavedPairs,
} from "../src/lib/optimization-intelligence-plane/m722-engine";
import { verifyM724ReusedM722Calibration } from "../src/lib/optimization-intelligence-plane/m724-levers";
import { runM726UnifiedDecision } from "../src/lib/optimization-intelligence-plane/m726-decision-core";
import { loadM726VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m726-experience-store";
import { assertM726Finite } from "../src/lib/optimization-intelligence-plane/m726-gate";
import {
  isM726SeedDisallowed,
  M726_BILLING,
  M726_HELDOUT_RECEIPT_REL_PATH,
  M726_HELDOUT_REPEAT_RECEIPT_REL_PATH,
  M726_HELDOUT_SPEC,
  M726_HONESTY_LABELS,
  M726_PROTOCOL_REL_PATH,
  M726_PROTOCOL_V2_1,
} from "../src/lib/optimization-intelligence-plane/m726-protocol";

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;
const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const seedsArg = args.find((a) => a.startsWith("--seeds="))?.split("=")[1];
  assert.ok(seedsArg, "Must pass --seeds=s1,s2,s3,s4");
  const seeds = seedsArg.split(",").map((s) => Number(s));
  assert.equal(seeds.length, 4, "Must provide exactly 4 fresh 726xxxxx seeds");
  for (const s of seeds) {
    assert.ok(Number.isInteger(s) && s >= 72600000 && s <= 72699999, "Seed out of 726xxxxx range: " + s);
    assert.equal(isM726SeedDisallowed(s), false, "Disallowed seed: " + s);
  }
  const isRepeat = args.includes("--repeat");
  const outRel = isRepeat ? M726_HELDOUT_REPEAT_RECEIPT_REL_PATH : M726_HELDOUT_RECEIPT_REL_PATH;

  const m711Cal = verifyM721ReusedCalibration();
  assert.equal(m711Cal.passed, true);
  const m722Cal = verifyM724ReusedM722Calibration();
  assert.equal(m722Cal.passed, true);

  const protoPath = path.join(process.cwd(), M726_PROTOCOL_REL_PATH);
  const protoRaw = JSON.parse(readFileSync(protoPath, "utf8")) as {
    protocolSha256: string;
    experienceReceiptSha256: string;
    m722EngineSha256: string;
  };
  assert.equal(protoRaw.m722EngineSha256, m722Cal.m722EngineSha256);

  const exp = loadM726VerifiedExperience();
  assert.equal(exp.receiptSha256, protoRaw.experienceReceiptSha256, "Experience receipt SHA mismatch vs frozen protocol");
  const m721Exp = loadM721VerifiedExperience();

  ensureM711Binaries();
  const host = readM711HostProfile();
  const workRoot = "/tmp/m726-heldout-" + (isRepeat ? "rep-" : "") + Date.now();
  mkdirSync(workRoot, { recursive: true });

  const mediumGemmRows: Record<string, unknown>[] = [];
  const otherClassRows: Record<string, unknown>[] = [];

  for (const seed of seeds) {
    const ws = deriveWorkloads(seed, "heldout").filter((x): x is MatrixWorkload => x.family === "small_matrix_kernel");
    for (let wi = 0; wi < ws.length; wi++) {
      const w = ws[wi]!;
      const regime = m712RegimeFor(w);
      const wDir = path.join(workRoot, "s-" + seed + "-" + regime);
      mkdirSync(wDir, { recursive: true });

      const aa = await measureM722Aa(w, path.join(wDir, "aa"), seed + wi * 31 + 11);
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

      const dec = await runM726UnifiedDecision({
        workload: w,
        bestFreeArm: sharedFree.arm,
        measuredBestFreeCoreMs: sharedFree.exec,
        bestFreeCandidate: sharedFree.lastCand,
        prebuiltManifest: exp.prebuiltManifest,
        posteriorModel: exp.posteriorModel,
        monitorConfig: exp.monitorConfig,
        fallbackProbeConfig: exp.fallbackProbeConfig,
        m721ClassPriors: m721Exp.classPriors,
        m721PreProbePriors: m721Exp.preProbePriors,
        m721PreProbeRoutingCoreMs: m721Exp.preProbeRoutingCoreMs,
        m721ProbeConfig: m721Exp.selectedConfig,
        host,
        noiseFloorPct: aa.noiseFloorPct,
        workDir: path.join(wDir, "M726"),
        searchSeeds: searchSeedsFor(seed, 3),
        confirmSeed: seed + 751,
        contextLabel: seed + ":" + w.workloadId + ":M726",
      });

      const pairs = await measureM722InterleavedPairs({
        workload: w,
        freeCandidate: sharedFree.lastCand,
        shiyanCandidate: dec.deployedCandidate,
        blocks: M726_PROTOCOL_V2_1.interleavedBlocks,
        seed: seed + 911 + wi * 17,
        workDir: path.join(wDir, "v21"),
        tag: regime,
      });

      const fullZ100 = exactWilcoxonHodgesLehmannCiV21({
        pairedBlockDiffs: pairs.pairedDiffs,
        freeExecBlockMs: pairs.freeExecMs,
        freeSearchSamples: sharedFree.searchSamples,
        shiyanSearchSamples: dec.probeSearchSamplesMs,
        fixedShiyanOneTimeCoreMs: dec.fixedFullBuildOneTimeCoreMs,
        jobs: 100,
        aaNoiseFloorPct: aa.noiseFloorPct,
        alphaOneSided: M726_PROTOCOL_V2_1.alphaOneSided,
      });
      const amortZ100 = exactWilcoxonHodgesLehmannCiV21({
        pairedBlockDiffs: pairs.pairedDiffs,
        freeExecBlockMs: pairs.freeExecMs,
        freeSearchSamples: sharedFree.searchSamples,
        shiyanSearchSamples: dec.probeSearchSamplesMs,
        fixedShiyanOneTimeCoreMs: dec.fixedAmortizedOneTimeCoreMs,
        jobs: 100,
        aaNoiseFloorPct: aa.noiseFloorPct,
        alphaOneSided: M726_PROTOCOL_V2_1.alphaOneSided,
      });

      assertM726Finite(fullZ100.median, "fullZ100.median");
      assertM726Finite(fullZ100.ciLow, "fullZ100.ciLow");
      assertM726Finite(fullZ100.ciHigh, "fullZ100.ciHigh");
      assertM726Finite(fullZ100.noiseFloorGuardMs, "fullZ100.guard");
      assertM726Finite(amortZ100.median, "amortZ100.median");

      const fullWin100 = fullZ100.v21Win && pairs.allAnswerPassed && !pairs.inconclusive;
      const amortWin100 = amortZ100.v21Win && pairs.allAnswerPassed && !pairs.inconclusive;
      const pairedDiffMedMs = assertM726Finite(median([...pairs.pairedDiffs]), "pairedDiffMedMs");
      const pairedFreeMedMs = assertM726Finite(median([...pairs.freeExecMs]), "pairedFreeMedMs");
      const pairedPerJobDeltaPct = assertM726Finite(
        dec.keptFallback ? 0 : r2((-pairedDiffMedMs / Math.max(0.1, pairedFreeMedMs)) * 100),
        "pairedPerJobDeltaPct",
      );

      const row = {
        seed,
        workloadId: w.workloadId,
        regime,
        dims: { batch: w.batchCount, m: w.m, n: w.n, k: w.k },
        aaNoiseFloorPct: r2(aa.noiseFloorPct),
        bestFreeArm: sharedFree.arm,
        sharedFreeMs: r2(sharedFree.exec),
        free100Ms: r1(sharedFree.total100),
        action: dec.action,
        keptFallback: dec.keptFallback,
        deployedCandidateId: dec.deployedCandidateId,
        fullUnamortizedBuildMs: r1(dec.fullUnamortizedBuildMs),
        billedMonitorCoreMs: r1(dec.billedMonitorCoreMs),
        billedProbeCoreMs: r1(dec.billedProbeCoreMs),
        fullBuildOneTimeMs: r1(dec.totalFullBuildOneTimeCoreMs),
        fullBuildV21Z100Ms: r1(fullZ100.median),
        fullBuildV21Ci100: [r1(fullZ100.ciLow), r1(fullZ100.ciHigh)],
        fullBuildV21Guard100Ms: r1(fullZ100.noiseFloorGuardMs),
        fullBuildV21Win100: fullWin100,
        fullBuildV21Inconclusive: pairs.inconclusive,
        amortizedV21Z100Ms: r1(amortZ100.median),
        amortizedV21Win100: amortWin100,
        pairedPerJobDiffMs: r2(pairedDiffMedMs),
        pairedPerJobDeltaPct,
        answerPassed: pairs.allAnswerPassed,
      };

      if (regime === "medium_gemm") {
        mediumGemmRows.push(row);
      } else {
        otherClassRows.push(row);
      }
      console.log(
        "[HELDOUT" + (isRepeat ? "-REP" : "") + "] seed=" + seed + " " + regime + " " +
          (fullWin100 ? "WIN" : "LOSS") + " (" + dec.action + ",1x=" + row.fullBuildOneTimeMs +
          ",Z=" + row.fullBuildV21Z100Ms + ",ciLo=" + row.fullBuildV21Ci100[0] + ",grd=" + row.fullBuildV21Guard100Ms +
          ",d=" + pairedPerJobDeltaPct + "%)",
      );
    }
  }

  const medWins = mediumGemmRows.filter((r) => r.fullBuildV21Win100 === true).length;
  const medAmortWins = mediumGemmRows.filter((r) => r.amortizedV21Win100 === true).length;
  const allRows = [...mediumGemmRows, ...otherClassRows];
  const worstMedDeltaPct = r2(Math.max(...mediumGemmRows.map((r) => Number(r.pairedPerJobDeltaPct))));
  const worstOtherDeltaPct = r2(Math.max(...otherClassRows.map((r) => Number(r.pairedPerJobDeltaPct))));
  const worstAllDeltaPct = r2(Math.max(...allRows.map((r) => Number(r.pairedPerJobDeltaPct))));
  const allAnswerPassed = allRows.every((r) => r.answerPassed === true);
  const zeroInconclusive = allRows.every((r) => r.fullBuildV21Inconclusive === false);

  const passed =
    medWins >= M726_HELDOUT_SPEC.minHeldOutMediumGemmWins &&
    worstAllDeltaPct <= M726_HELDOUT_SPEC.maxWorstRegressionPctAllClasses &&
    allAnswerPassed &&
    zeroInconclusive;

  const body = {
    milestone: "M726",
    kind: isRepeat ? "M726_SEALED_HELDOUT_REPEAT" : "M726_SEALED_HELDOUT",
    generatedAtUtc: new Date().toISOString(),
    honestyLabels: M726_HONESTY_LABELS,
    protocolV21: M726_PROTOCOL_V2_1,
    measurementConfig: M722_MEASUREMENT_CONFIG,
    billing: M726_BILLING,
    heldOutSpec: M726_HELDOUT_SPEC,
    frozenProtocolSha256: protoRaw.protocolSha256,
    experienceReceiptSha256: exp.receiptSha256,
    seeds,
    summary: {
      mediumGemmFullBuildWins: medWins,
      mediumGemmTotal: mediumGemmRows.length,
      mediumGemmAmortizedWins: medAmortWins,
      worstMediumGemmPairedDeltaPct: worstMedDeltaPct,
      worstOtherClassesPairedDeltaPct: worstOtherDeltaPct,
      worstAllClassesPairedDeltaPct: worstAllDeltaPct,
      allAnswerPassed,
      zeroInconclusive,
      passed,
    },
    mediumGemmRows,
    otherClassRows,
  };
  const receipt = { ...body, receiptSha256: sha256Canonical(body) };

  writeFileSync(path.join(process.cwd(), outRel), JSON.stringify(receipt, null, 2) + "\n", "utf8");
  rmSync(workRoot, { recursive: true, force: true });
  console.log("WROTE", outRel, "passed=" + passed, "medWins=" + medWins + "/4", "worstAll=" + worstAllDeltaPct + "%");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
