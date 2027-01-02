/**
 * M724 Sealed Held-Out / Repeat Runner (CPU_LIVE):
 *  - Requires frozen m724-protocol.json committed BEFORE held-out seeds are drawn.
 *  - Runs 4 fresh 724xxxxx seeds:
 *      * Primary: medium_gemm workloads across the 4 seeds (>= 3/4 full-build v2.1 N=100 wins, worst paired <= +5%).
 *      * No-regression check: the other 3 workload classes on each seed (worst paired <= +5%).
 *  - Uses ONE CODE PATH: runM724UnifiedDecision + measureM722InterleavedPairs + measureM722Aa.
 */
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { median } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { deriveWorkloads, searchSeedsFor } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { runM711BaselineArm } from "../src/lib/optimization-intelligence-plane/m711-engine";
import { ensureM711Binaries, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { m712RegimeFor } from "../src/lib/optimization-intelligence-plane/m712-archive";
import { verifyM721ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m721-decision-core";
import {
  exactWilcoxonHodgesLehmannCiV21,
  M722_MEASUREMENT_CONFIG,
  measureM722Aa,
  measureM722InterleavedPairs,
} from "../src/lib/optimization-intelligence-plane/m722-engine";
import { runM724UnifiedDecision } from "../src/lib/optimization-intelligence-plane/m724-decision-core";
import { loadM724VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m724-experience-store";
import { verifyM724ReusedM722Calibration } from "../src/lib/optimization-intelligence-plane/m724-levers";
import {
  isM724SeedDisallowed,
  M724_BILLING,
  M724_HELDOUT_RECEIPT_REL_PATH,
  M724_HELDOUT_REPEAT_RECEIPT_REL_PATH,
  M724_HELDOUT_SPEC,
  M724_HONESTY_LABELS,
  M724_PROTOCOL_REL_PATH,
  M724_PROTOCOL_V2_1,
} from "../src/lib/optimization-intelligence-plane/m724-protocol";

const r1 = (v: number) => Math.round(v * 10) / 10;
function assertFinite(v: number, label: string): number {
  if (typeof v !== "number" || !Number.isFinite(v)) {
    throw new Error("M724_HELDOUT_FAIL_CLOSED_NON_FINITE: " + label + "=" + String(v));
  }
  return v;
}
const r2 = (v: number) => Math.round(v * 100) / 100;
const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const seedsArg = args.find((a) => a.startsWith("--seeds="))?.split("=")[1];
  assert.ok(seedsArg, "Must pass --seeds=s1,s2,s3,s4");
  const seeds = seedsArg.split(",").map((s) => Number(s));
  assert.equal(seeds.length, 4, "Must provide exactly 4 fresh 724xxxxx seeds");
  for (const s of seeds) {
    assert.ok(Number.isInteger(s) && s >= 72400000 && s <= 72499999, "Seed out of 724xxxxx range: " + s);
    assert.equal(isM724SeedDisallowed(s), false, "Disallowed seed: " + s);
  }
  const isRepeat = args.includes("--repeat");
  const outRel = isRepeat ? M724_HELDOUT_REPEAT_RECEIPT_REL_PATH : M724_HELDOUT_RECEIPT_REL_PATH;

  const m711Cal = verifyM721ReusedCalibration();
  assert.equal(m711Cal.passed, true);
  const m722Cal = verifyM724ReusedM722Calibration();
  assert.equal(m722Cal.passed, true);

  const protoPath = path.join(process.cwd(), M724_PROTOCOL_REL_PATH);
  const protoRaw = JSON.parse(readFileSync(protoPath, "utf8")) as {
    protocolSha256: string;
    experienceReceiptSha256: string;
    m722EngineSha256: string;
  };
  assert.equal(protoRaw.m722EngineSha256, m722Cal.m722EngineSha256);

  const exp = loadM724VerifiedExperience();
  assert.equal(exp.receiptSha256, protoRaw.experienceReceiptSha256, "Experience receipt SHA mismatch vs frozen protocol");

  ensureM711Binaries();
  const host = readM711HostProfile();
  const workRoot = "/tmp/m724-heldout-" + (isRepeat ? "rep-" : "") + Date.now();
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

      const dec = await runM724UnifiedDecision({
        workload: w,
        bestFreeArm: sharedFree.arm,
        measuredBestFreeCoreMs: sharedFree.exec,
        bestFreeCandidate: sharedFree.lastCand,
        prebuiltManifest: exp.prebuiltManifest,
        preProbePriors: exp.preProbePriors,
        preProbeRoutingCoreMs: exp.preProbeRoutingCoreMs,
        classPriors: exp.classPriors,
        config: exp.selectedProbeConfig,
        host,
        noiseFloorPct: aa.noiseFloorPct,
        workDir: path.join(wDir, "M724"),
        searchSeeds: sSeeds,
        confirmSeed: seed + 751,
        contextLabel: seed + ":" + w.workloadId + ":M724",
      });

      const fixedFullBuild = assertFinite(dec.fullUnamortizedBuildMs, "fullUnamortizedBuildMs") +
        assertFinite(dec.billedLoadVerifyMs, "billedLoadVerifyMs") +
        assertFinite(dec.extraProbeCoreMs, "extraProbeCoreMs");
      const fixedAmort = dec.billedAmortizedArtifactCoreMs + dec.extraProbeCoreMs;

      const pairs = await measureM722InterleavedPairs({
        workload: w,
        freeCandidate: sharedFree.lastCand,
        shiyanCandidate: dec.deployedCandidate,
        blocks: M724_PROTOCOL_V2_1.interleavedBlocks,
        seed: seed + 263 + 724,
        workDir: path.join(wDir, "v21"),
        tag: "m724",
      });

      const fullZ100 = exactWilcoxonHodgesLehmannCiV21({
        pairedBlockDiffs: pairs.pairedDiffs,
        freeExecBlockMs: pairs.freeExecMs,
        freeSearchSamples: sharedFree.searchSamples,
        shiyanSearchSamples: dec.probeSearchSamplesMs,
        fixedShiyanOneTimeCoreMs: fixedFullBuild,
        jobs: 100,
        aaNoiseFloorPct: aa.noiseFloorPct,
        alphaOneSided: M724_PROTOCOL_V2_1.alphaOneSided,
      });
      const amortZ100 = exactWilcoxonHodgesLehmannCiV21({
        pairedBlockDiffs: pairs.pairedDiffs,
        freeExecBlockMs: pairs.freeExecMs,
        freeSearchSamples: sharedFree.searchSamples,
        shiyanSearchSamples: dec.probeSearchSamplesMs,
        fixedShiyanOneTimeCoreMs: fixedAmort,
        jobs: 100,
        aaNoiseFloorPct: aa.noiseFloorPct,
        alphaOneSided: M724_PROTOCOL_V2_1.alphaOneSided,
      });

      assertFinite(fullZ100.median, "fullZ100.median");
      assertFinite(fullZ100.ciLow, "fullZ100.ciLow");
      assertFinite(fullZ100.ciHigh, "fullZ100.ciHigh");
      assertFinite(fullZ100.noiseFloorGuardMs, "fullZ100.noiseFloorGuardMs");
      const fullWin = fullZ100.v21Win && pairs.allAnswerPassed && !pairs.inconclusive;
      const amortWin = amortZ100.v21Win && pairs.allAnswerPassed && !pairs.inconclusive;
      const pairedDiffMedMs = median([...pairs.pairedDiffs]);
      const pairedFreeMedMs = median([...pairs.freeExecMs]);
      const pairedPerJobDeltaPct = dec.keptFallback ? 0 : r2((-pairedDiffMedMs / Math.max(0.1, pairedFreeMedMs)) * 100);

      const row = {
        seed,
        workloadId: w.workloadId,
        regime,
        dims: { batch: w.batchCount, m: w.m, n: w.n, k: w.k },
        aaNoiseFloorPct: r2(aa.noiseFloorPct),
        bestFreeArm: sharedFree.arm,
        sharedFreeMs: r2(sharedFree.exec),
        action: dec.action,
        keptFallback: dec.keptFallback,
        deployedCandidateId: dec.deployedCandidateId,
        fullUnamortizedBuildMs: r1(dec.fullUnamortizedBuildMs),
        billedProbeCoreMs: r1(dec.totalProbeCoreMs),
        fullBuildOneTimeMs: r1(dec.totalFullBuildOneTimeCoreMs),
        fullBuildV21Z100Ms: r1(fullZ100.median),
        fullBuildV21Ci100: [r1(fullZ100.ciLow), r1(fullZ100.ciHigh)],
        fullBuildV21Guard100Ms: r1(fullZ100.noiseFloorGuardMs),
        fullBuildV21Win100: fullWin,
        fullBuildV21Inconclusive: pairs.inconclusive,
        amortizedV21Z100Ms: r1(amortZ100.median),
        amortizedV21Win100: amortWin,
        pairedPerJobDiffMs: r2(pairedDiffMedMs),
        pairedPerJobDeltaPct,
        answerPassed: pairs.allAnswerPassed,
      };

      if (regime === "medium_gemm") mediumGemmRows.push(row);
      else otherClassRows.push(row);

      console.log(
        "[HELDOUT" + (isRepeat ? " REP" : "") + "] seed=" + seed + " " + regime.padEnd(13) +
        " " + (fullWin ? "WIN " : "LOSS") + " act=" + dec.action.padEnd(17) +
        " 1x=" + row.fullBuildOneTimeMs + " Z=" + row.fullBuildV21Z100Ms +
        " ciLo=" + row.fullBuildV21Ci100[0] + " grd=" + row.fullBuildV21Guard100Ms +
        " paired=" + pairedPerJobDeltaPct + "%",
      );
    }
  }

  const mgWins = mediumGemmRows.filter((r) => r.fullBuildV21Win100 === true).length;
  const mgAmortWins = mediumGemmRows.filter((r) => r.amortizedV21Win100 === true).length;
  const mgWorstReg = r2(Math.max(...mediumGemmRows.map((r) => Number(r.pairedPerJobDeltaPct))));
  const otherWorstReg = r2(Math.max(...otherClassRows.map((r) => Number(r.pairedPerJobDeltaPct))));
  const allAnswer = [...mediumGemmRows, ...otherClassRows].every((r) => r.answerPassed === true);
  const zeroInconclusive = [...mediumGemmRows, ...otherClassRows].every((r) => r.fullBuildV21Inconclusive === false);

  const passed =
    mgWins >= M724_HELDOUT_SPEC.minFullBuildWins &&
    mgWorstReg <= M724_HELDOUT_SPEC.maxWorstPerJobRegressionPct &&
    otherWorstReg <= M724_HELDOUT_SPEC.otherClassesMaxWorstRegressionPct &&
    allAnswer &&
    zeroInconclusive;

  const body = {
    milestone: "M724",
    kind: isRepeat ? "M724_SEALED_HELDOUT_REPEAT" : "M724_SEALED_HELDOUT",
    generatedAtUtc: new Date().toISOString(),
    honestyLabels: M724_HONESTY_LABELS,
    protocolV21: M724_PROTOCOL_V2_1,
    measurementConfig: M722_MEASUREMENT_CONFIG,
    billing: M724_BILLING,
    heldOutSpec: M724_HELDOUT_SPEC,
    protocolSha256: protoRaw.protocolSha256,
    experienceReceiptSha256: exp.receiptSha256,
    seeds,
    mediumGemmFullBuildWins: mgWins,
    mediumGemmAmortizedWins: mgAmortWins,
    mediumGemmTotal: mediumGemmRows.length,
    mediumGemmWorstPairedRegressionPct: mgWorstReg,
    otherClassesWorstPairedRegressionPct: otherWorstReg,
    allAnswerPassed: allAnswer,
    zeroInconclusive,
    passed,
    mediumGemmRows,
    otherClassRows,
  };

  const receipt = { ...body, receiptSha256: sha256Canonical(body) };
  writeFileSync(path.join(process.cwd(), outRel), JSON.stringify(receipt, null, 2) + "\n", "utf8");
  rmSync(workRoot, { recursive: true, force: true });
  console.log("=== M724 " + (isRepeat ? "REPEAT" : "HELDOUT") + " SEALED: passed=" + passed + " mg=" + mgWins + "/4 amort=" + mgAmortWins + "/4 worstMg=" + mgWorstReg + "% worstOther=" + otherWorstReg + "% ===");
  console.log("WROTE " + outRel + " sha256=" + receipt.receiptSha256);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
